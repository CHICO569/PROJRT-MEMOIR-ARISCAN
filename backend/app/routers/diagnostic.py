import asyncio

from fastapi import APIRouter, HTTPException, Query

from app.agents.capteur_agent import evaluer_mesures_capteur
from app.agents.drone_ia_agent import ESPECES_VALIDES, agreger_especes_observees
from app.agents.fusion_agent import fusionner_diagnostics
from app.agents.isdasoil_agent import IsdaSoilError, query_isdasoil
from app.agents.pedologique_agent import PedologiqueError, evaluer_test_pedologique
from app.agents.soilgrids_agent import SoilGridsError, query_soilgrids
from app.database import obtenir_session
from app.models import Diagnostic
from app.schemas import CapteurMesuresInput, FusionDiagnosticRequest

router = APIRouter(prefix="/api/diagnostic", tags=["diagnostic"])


@router.get("/soilgrids")
async def get_soilgrids_diagnostic(
    lat: float = Query(..., ge=-90, le=90, description="Latitude de la parcelle"),
    lon: float = Query(..., ge=-180, le=180, description="Longitude de la parcelle"),
) -> dict:
    """Interroge les deux sources de données sol en parallèle (iSDAsoil primaire +
    SoilGrids référence) et retourne les deux résultats pour comparaison."""
    isda_result, sg_result = await asyncio.gather(
        query_isdasoil(lat, lon),
        query_soilgrids(lat, lon),
        return_exceptions=True,
    )
    return {
        "isdasoil": isda_result if not isinstance(isda_result, Exception) else {"erreur": str(isda_result)},
        "soilgrids_reference": sg_result if not isinstance(sg_result, Exception) else {"erreur": str(sg_result)},
    }


@router.post("/fusion")
async def post_diagnostic_fusion(payload: FusionDiagnosticRequest) -> dict:
    """Architecture dual-source :
    - iSDAsoil (30 m, Afrique) : source primaire qui alimente la fusion comme
      source satellite principale (clé "soilgrids" dans la fusion pour compatibilité).
    - SoilGrids (250 m, mondial) : source de référence/comparaison appelée en
      parallèle, stockée dans sources_json.soilgrids_reference — n'influence pas
      la fusion, sert à l'étude comparative iSDAsoil vs SoilGrids vs terrain.

    Dégrade proprement si une source est indisponible : l'échec est reporté dans
    "erreurs", pas masqué, et la fusion continue avec les sources restantes."""

    erreurs: dict[str, str] = {}

    # Appels parallèles : iSDAsoil (primaire) + SoilGrids (référence) simultanément
    isda_result_raw, sg_result_raw = await asyncio.gather(
        query_isdasoil(payload.lat, payload.lon),
        query_soilgrids(payload.lat, payload.lon),
        return_exceptions=True,
    )

    if isinstance(isda_result_raw, (IsdaSoilError, Exception)):
        isda_result = None
        erreurs["isdasoil"] = str(isda_result_raw)
    else:
        isda_result = isda_result_raw

    if isinstance(sg_result_raw, (SoilGridsError, Exception)):
        soilgrids_reference = None
        erreurs["soilgrids_reference"] = str(sg_result_raw)
    else:
        soilgrids_reference = sg_result_raw

    pedologique_result = None
    if payload.test_pedologique is not None:
        try:
            pedologique_result = evaluer_test_pedologique(**payload.test_pedologique.model_dump())
        except PedologiqueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    capteur_result = (
        evaluer_mesures_capteur(**payload.mesures_capteur.model_dump())
        if payload.mesures_capteur is not None
        else None
    )

    # Agent Drone/IA : espèces des photos déjà classées (POST /api/ia/espece) puis
    # confirmées par l'utilisateur. Aucune photo -> source absente de la fusion.
    drone_ia_result = None
    if payload.especes_observees:
        inconnues = {o.espece for o in payload.especes_observees if o.espece not in ESPECES_VALIDES}
        if inconnues:
            raise HTTPException(status_code=422, detail=f"Espèces inconnues : {inconnues}")
        drone_ia_result = agreger_especes_observees([o.model_dump() for o in payload.especes_observees])

    # iSDAsoil joue le rôle de source satellite principale dans la fusion
    # (clé "soilgrids" conservée pour compatibilité avec fusion_agent.py).
    # SoilGrids est passé séparément comme référence, hors fusion.
    fusion_result = fusionner_diagnostics({
        "drone_ia": drone_ia_result,
        "soilgrids": isda_result,   # iSDAsoil = source primaire dans la hiérarchie
        "pedologique": pedologique_result,
        "capteur": capteur_result,
    })

    diagnostic_id = None
    if payload.zone_id is not None:
        # Texture : on utilise la texture iSDAsoil (source primaire)
        isda_texture = (isda_result or {}).get("texture", {})
        npk = (capteur_result or {}).get("npk_indicatif", {})
        valeurs = dict(
            texture_argile=isda_texture.get("argile_pct"),
            texture_sable=isda_texture.get("sable_pct"),
            texture_limon=isda_texture.get("limon_pct"),
            ph=fusion_result["ph"]["ph_final"],
            azote=npk.get("azote_mg_kg", {}).get("valeur"),
            phosphore=npk.get("phosphore_mg_kg", {}).get("valeur"),
            potassium=npk.get("potassium_mg_kg", {}).get("valeur"),
            conductivite_electrique=(capteur_result or {}).get("mesures", {}).get("conductivite_electrique_ms_cm"),
            npk_indicatif_non_valide=capteur_result is not None,
            sources_json={
                "etape": "fusion",
                "drone_ia": drone_ia_result,
                # iSDAsoil = source primaire (rôle satellite dans la fusion)
                "isdasoil": isda_result,
                # SoilGrids = référence comparaison uniquement
                "soilgrids_reference": soilgrids_reference,
                "pedologique": pedologique_result,
                "capteur": capteur_result,
                "fusion": fusion_result,
            },
            niveau_confiance=fusion_result["niveau_confiance_final"],
        )
        async with obtenir_session() as db:
            diagnostic = await db.get(Diagnostic, payload.diagnostic_id) if payload.diagnostic_id else None
            if diagnostic is not None and diagnostic.zone_id == payload.zone_id:
                for champ, valeur in valeurs.items():
                    if valeur is not None or champ in ("sources_json", "niveau_confiance"):
                        setattr(diagnostic, champ, valeur)
            else:
                diagnostic = Diagnostic(zone_id=payload.zone_id, **valeurs)
                db.add(diagnostic)
            await db.commit()
            await db.refresh(diagnostic)
            diagnostic_id = diagnostic.id

    return {
        "drone_ia": drone_ia_result,
        "isdasoil": isda_result,
        "soilgrids_reference": soilgrids_reference,
        "pedologique": pedologique_result,
        "capteur": capteur_result,
        "fusion": fusion_result,
        "erreurs": erreurs,
        "diagnostic_id": diagnostic_id,
    }


@router.post("/capteur")
async def post_diagnostic_capteur(payload: CapteurMesuresInput) -> dict:
    """Harmonise les mesures du capteur 8-en-1 via l'Agent Capteur. Ne lève jamais
    d'erreur sur des valeurs hors plage : elles sont signalées dans "anomalies" avec
    un niveau de confiance dégradé, plutôt que de faire échouer la requête. Ne touche
    à aucune base de données."""
    return evaluer_mesures_capteur(**payload.model_dump())
