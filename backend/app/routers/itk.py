from fastapi import APIRouter, HTTPException

from app.agents.culture_agent import recommander_cultures
from app.agents.cultures_reference import CULTURES
from app.agents.fertilisation_agent import calculer_fertilisation
from app.agents.irrigation_agent import OpenMeteoError, calculer_besoin_irrigation
from app.agents.semis_agent import calculer_semis
from app.agents.validation_agent import valider_itk
from app.database import obtenir_session
from app.models import ITK
from app.schemas import ITKRequest

router = APIRouter(prefix="/api/itk", tags=["itk"])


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

    tracabilite = [
        {"agent": "culture", "confiance": None, "detail": "classement complet dans 'cultures_classees'"},
        {"agent": "fertilisation", "confiance": fertilisation["niveau_confiance"]},
        {"agent": "irrigation", "confiance": irrigation["niveau_confiance"] if irrigation else None},
        {"agent": "semis", "confiance": semis["niveau_confiance"]},
        {"agent": "validation", "confiance": None, "detail": validation["statut"]},
    ]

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
    }
