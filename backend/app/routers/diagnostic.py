from fastapi import APIRouter, HTTPException, Query

from app.agents.capteur_agent import evaluer_mesures_capteur
from app.agents.drone_ia_agent import classifier_vegetation_indicatrice
from app.agents.fusion_agent import fusionner_diagnostics
from app.agents.pedologique_agent import PedologiqueError, evaluer_test_pedologique
from app.agents.soilgrids_agent import SoilGridsError, query_soilgrids
from app.schemas import CapteurMesuresInput, FusionDiagnosticRequest

router = APIRouter(prefix="/api/diagnostic", tags=["diagnostic"])


@router.get("/soilgrids")
async def get_soilgrids_diagnostic(
    lat: float = Query(..., ge=-90, le=90, description="Latitude de la parcelle"),
    lon: float = Query(..., ge=-180, le=180, description="Longitude de la parcelle"),
) -> dict:
    """Interroge l'Agent SoilGrids pour les coordonnées données. Ne touche à aucune
    base de données — appel HTTP externe pur (voir agents/soilgrids_agent.py)."""
    try:
        return await query_soilgrids(lat, lon)
    except SoilGridsError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/fusion")
async def post_diagnostic_fusion(payload: FusionDiagnosticRequest) -> dict:
    """Appelle l'Agent SoilGrids (coordonnées) et l'Agent Pédologique (test manuel),
    puis les fait arbitrer par l'Agent de fusion. Ne touche à aucune base de données.

    Dégrade proprement si SoilGrids est indisponible (timeout/erreur réseau) : la
    fusion se poursuit avec les sources restantes plutôt que d'échouer entièrement —
    l'échec est reporté dans "erreurs", pas masqué."""

    erreurs: dict[str, str] = {}

    try:
        soilgrids_result = await query_soilgrids(payload.lat, payload.lon)
    except SoilGridsError as exc:
        soilgrids_result = None
        erreurs["soilgrids"] = str(exc)

    try:
        pedologique_result = evaluer_test_pedologique(**payload.test_pedologique.model_dump())
    except PedologiqueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    capteur_result = (
        evaluer_mesures_capteur(**payload.mesures_capteur.model_dump())
        if payload.mesures_capteur is not None
        else None
    )

    drone_ia_result = (
        classifier_vegetation_indicatrice(graine_aleatoire=payload.drone_ia_graine)
        if payload.simuler_drone_ia
        else None
    )

    fusion_result = fusionner_diagnostics({
        "drone_ia": drone_ia_result,
        "soilgrids": soilgrids_result,
        "pedologique": pedologique_result,
        "capteur": capteur_result,
    })

    return {
        "drone_ia": drone_ia_result,
        "soilgrids": soilgrids_result,
        "pedologique": pedologique_result,
        "capteur": capteur_result,
        "fusion": fusion_result,
        "erreurs": erreurs,
    }


@router.post("/capteur")
async def post_diagnostic_capteur(payload: CapteurMesuresInput) -> dict:
    """Harmonise les mesures du capteur 8-en-1 via l'Agent Capteur. Ne lève jamais
    d'erreur sur des valeurs hors plage : elles sont signalées dans "anomalies" avec
    un niveau de confiance dégradé, plutôt que de faire échouer la requête. Ne touche
    à aucune base de données."""
    return evaluer_mesures_capteur(**payload.model_dump())
