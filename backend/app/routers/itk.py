import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.culture_agent import recommander_cultures
from app.agents.cultures_reference import CULTURES
from app.agents.fertilisation_agent import calculer_fertilisation
from app.agents.irrigation_agent import OpenMeteoError, calculer_besoin_irrigation
from app.agents.semis_agent import calculer_semis
from app.agents.validation_agent import valider_itk
from app.database import DatabaseIndisponibleError, get_db, obtenir_session
from app.models import ITK, TracabiliteITK
from app.schemas import ITKRequest, TracabiliteITKRead
from app.services.itk_videos import video_fertilisation, video_irrigation, video_semis

router = APIRouter(prefix="/api/itk", tags=["itk"])


def _lignes_diagnostic(payload: ITKRequest) -> list[dict]:
    """Traçabilité de l'arbitrage du diagnostic (texture + pH), si le résumé de la fusion
    est fourni : règle appliquée et niveau de désaccord (faible / modéré / fort)."""
    fusion = payload.fusion_diagnostic
    if not fusion:
        return []
    divergences = fusion.get("divergences") or []
    niveau = lambda propriete: next(  # noqa: E731
        (d.get("niveau_desaccord") for d in divergences if d.get("propriete") == propriete), None
    )
    niveau_texture = niveau("texture")
    lignes = [{
        "champ": "diagnostic.texture_finale",
        "valeur": str(payload.texture_finale),
        "source": "Agent de fusion",
        "agent_responsable": "fusion",
        "regle_appliquee": (
            f"{fusion.get('regle_appliquee')} — désaccord {niveau_texture or 'aucun'}"
            + (f" — {fusion['recommandation']}" if fusion.get("recommandation") else "")
        ),
        "niveau_confiance": payload.niveau_confiance_diagnostic,
    }]
    ph = fusion.get("ph") or {}
    if ph.get("ph_final") is not None:
        lignes.append({
            "champ": "diagnostic.ph",
            "valeur": str(ph["ph_final"]),
            "source": "SoilGrids" if ph.get("source") == "soilgrids" else "Capteur 8-en-1",
            "agent_responsable": "fusion",
            "regle_appliquee": (
                "hiérarchie fertilité : SoilGrids > capteur"
                + (f" (pH capteur {ph['ph_capteur']}, écart {ph['ecart']}, désaccord {ph['niveau_desaccord']})"
                   if ph.get("ecart") is not None else "")
            ),
            "niveau_confiance": None,
        })
    return lignes


def _construire_tracabilite(
    code_culture: str, fertilisation: dict, irrigation: dict | None, semis: dict, validation: dict
) -> list[dict]:
    """Construit les lignes de traçabilité (méthodologie section 14) — une entrée par
    élément de recommandation, pas un blob unique, pour pouvoir justifier CE chiffre
    précis indépendamment des autres (TÂCHE 3bis). Retourné ici en dict simples ;
    persisté tel quel dans `tracabilite_itk` par l'appelant si l'ITK est sauvegardé."""

    lignes = [
        {
            "champ": "culture_recommandee",
            "valeur": code_culture,
            "source": "Référentiel cultures (bassin arachidier)",
            "agent_responsable": "culture",
            "regle_appliquee": "score = 0.5*texture + 0.3*pH + 0.2*saison",
            "niveau_confiance": None,
        }
    ]

    if fertilisation["type_recommandation"] == "quantitative":
        for nutriment, detail in fertilisation["deficits_kg_ha"].items():
            lignes.append({
                "champ": f"fertilisation.{nutriment}.deficit_kg_ha",
                "valeur": str(detail["deficit_kg_ha"]),
                "source": "Capteur 8-en-1 + référentiel besoins culture",
                "agent_responsable": "fertilisation",
                "regle_appliquee": "deficit = besoin_culture_kg_ha - disponibilite_sol_kg_ha",
                "niveau_confiance": fertilisation["niveau_confiance"],
            })
    else:
        lignes.append({
            "champ": "fertilisation.mention",
            "valeur": fertilisation["mention"],
            "source": "Agent Capteur (npk_indicatif_non_valide=true)",
            "agent_responsable": "fertilisation",
            "regle_appliquee": "règle de prudence méthodologique (section 7.2/6.11) : pas de dose chiffrée si fiabilité NPK non validée",
            "niveau_confiance": fertilisation["niveau_confiance"],
        })

    if irrigation is not None:
        for champ, source, regle in [
            ("et0_mm", "Open-Meteo", "ET0 FAO Penman-Monteith fourni par Open-Meteo"),
            ("etc_mm", "Calcul interne", "ETc = ET0 × Kc"),
            ("besoin_net_mm", "Calcul interne", "besoin_net = ETc - pluie_efficace - réserve_utile"),
            ("besoin_brut_mm", "Calcul interne", "besoin_brut = besoin_net / efficience"),
            ("volume_net_l", "Calcul interne", "volume_net = besoin_net_mm * surface_m2"),
            ("volume_brut_l", "Calcul interne", "volume_brut = besoin_brut_mm * surface_m2"),
        ]:
            lignes.append({
                "champ": f"irrigation.{champ}",
                "valeur": str(irrigation.get(champ)),
                "source": source,
                "agent_responsable": "irrigation",
                "regle_appliquee": regle,
                "niveau_confiance": irrigation["niveau_confiance"],
            })

    for champ, regle in [
        ("n_plants", "n_plants = densite_ha * surface_ha"),
        ("quantite_semences_kg", "quantite = n_plants * PMG_g / (1000 * taux_germination) / 1000"),
    ]:
        lignes.append({
            "champ": f"semis.{champ}",
            "valeur": str(semis.get(champ)),
            "source": "Référentiel cultures",
            "agent_responsable": "semis",
            "regle_appliquee": regle,
            "niveau_confiance": semis["niveau_confiance"],
        })

    lignes.append({
        "champ": "validation.statut",
        "valeur": validation["statut"],
        "source": "Agent de validation",
        "agent_responsable": "validation",
        "regle_appliquee": "5 vérifications de cohérence inter-agents (voir validation_agent.py)",
        "niveau_confiance": None,
    })

    return lignes


@router.post("")
async def post_itk(payload: ITKRequest) -> dict:
    """Orchestre les 5 agents de génération de l'ITK (méthodologie section 7), dans
    l'ordre : Culture -> Fertilisation -> Irrigation -> Semis -> Validation. Le
    diagnostic fusionné (texture, pH, confiance) est fourni en entrée par l'appelant
    — cet endpoint ne recalcule pas la fusion (voir POST /api/diagnostic/fusion pour
    ça). Ne touche à la base de données que si `zone_id` ET `diagnostic_id` sont
    fournis (persistance dans `itk`) — omis, aucune écriture."""

    classement_cultures = recommander_cultures(
        texture_finale=payload.texture_finale,
        saison=payload.saison,
        ph=payload.ph,
    )

    if payload.culture is not None:
        culture_choisie = next(
            (c for c in classement_cultures if c["culture"] == payload.culture), None
        )
        if culture_choisie is None:
            raise HTTPException(status_code=422, detail=f"Culture inconnue : {payload.culture!r}")
    else:
        culture_choisie = classement_cultures[0]  # meilleur score

    code_culture = culture_choisie["culture"]

    fertilisation = calculer_fertilisation(code_culture, payload.npk_disponible)

    erreurs: dict[str, str] = {}
    try:
        irrigation = await calculer_besoin_irrigation(
            payload.lat,
            payload.lon,
            kc=CULTURES[code_culture]["kc_mid"],
            texture_finale=payload.texture_finale,
            surface_m2=payload.surface_m2,
            efficience=payload.efficience_irrigation,
        )
    except OpenMeteoError as exc:
        irrigation = None
        erreurs["irrigation"] = str(exc)

    semis = calculer_semis(code_culture, payload.surface_m2)

    if irrigation is not None:
        validation = valider_itk(
            culture_choisie=culture_choisie,
            fertilisation=fertilisation,
            irrigation=irrigation,
            semis=semis,
            surface_m2=payload.surface_m2,
            texture_finale=payload.texture_finale,
        )
    else:
        validation = {
            "source": "validation",
            "statut": "incomplet",
            "verifications_effectuees": [],
            "incoherences": [{"type": "irrigation_indisponible", "detail": erreurs.get("irrigation", "inconnue")}],
        }

    tracabilite = _lignes_diagnostic(payload) + _construire_tracabilite(
        code_culture, fertilisation, irrigation, semis, validation
    )

    itk_id = None
    if payload.zone_id is not None and payload.diagnostic_id is not None:
        itk_row = ITK(
            zone_id=payload.zone_id,
            diagnostic_id=payload.diagnostic_id,
            culture_recommandee=code_culture,
            fertilisation_json=fertilisation,
            irrigation_json=irrigation,
            densite_semis_json=semis,
            # Choix pragmatique : pas un seul "niveau_confiance" agrégé calculé par un
            # agent dédié pour l'ITK complet — on reprend celui du diagnostic fusionné
            # fourni par l'appelant, le facteur limitant le plus en amont de la chaîne.
            niveau_confiance=payload.niveau_confiance_diagnostic,
        )
        async with obtenir_session() as db:
            db.add(itk_row)
            await db.commit()
            await db.refresh(itk_row)
            itk_id = itk_row.id

            # TÂCHE 3bis : persiste la traçabilité (avant cette correction, elle
            # n'existait que dans cette réponse HTTP, perdue dès l'appel terminé —
            # invérifiable après coup, ex. à la soutenance ou par AgriBot plus tard).
            db.add_all([TracabiliteITK(itk_id=itk_id, **ligne) for ligne in tracabilite])
            await db.commit()

    # Suggestion vidéo contextuelle (2026-10-02) — une vidéo par section ITK réelle,
    # pas un catalogue séparé (voir services/itk_videos.py). `obtenir_session()`
    # plutôt que `Depends(get_db)` : cet endpoint doit continuer à fonctionner sans
    # DATABASE_URL configuré (voir le reste de cette fonction, persistance déjà
    # optionnelle) — une suggestion vidéo manquante n'est jamais bloquante.
    videos = {"fertilisation": None, "irrigation": None, "semis": None}
    try:
        async with obtenir_session() as db_videos:
            videos["fertilisation"] = await video_fertilisation(db_videos, fertilisation, payload.texture_finale, payload.langue)
            videos["irrigation"] = await video_irrigation(db_videos, irrigation, payload.langue)
            videos["semis"] = await video_semis(db_videos, code_culture, payload.langue)
    except DatabaseIndisponibleError:
        pass

    return {
        "diagnostic_utilise": {
            "texture_finale": payload.texture_finale,
            "ph": payload.ph,
            "niveau_confiance": payload.niveau_confiance_diagnostic,
        },
        "cultures_classees": classement_cultures,
        "culture_choisie": culture_choisie,
        "fertilisation": fertilisation,
        "irrigation": irrigation,
        "semis": semis,
        "validation": validation,
        "tracabilite": tracabilite,
        "erreurs": erreurs,
        "itk_id": itk_id,
        "videos": videos,
    }


@router.get("/{itk_id}/tracabilite", response_model=list[TracabiliteITKRead])
async def get_tracabilite_itk(itk_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> list[TracabiliteITK]:
    """TÂCHE 3bis : relit la traçabilité persistée d'un ITK déjà généré — permet de
    justifier une recommandation après coup (soutenance, ou AgriBot citant ses
    sources précisément), indépendamment de la réponse HTTP originale de POST
    /api/itk qui a depuis longtemps disparu."""
    resultat = await db.execute(
        select(TracabiliteITK).where(TracabiliteITK.itk_id == itk_id).order_by(TracabiliteITK.created_at)
    )
    lignes = list(resultat.scalars().all())
    if not lignes:
        raise HTTPException(status_code=404, detail="Aucune traçabilité trouvée pour cet itk_id")
    return lignes
