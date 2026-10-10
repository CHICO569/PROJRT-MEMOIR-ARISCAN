from fastapi import APIRouter, HTTPException, Query

from app.agents.capteur_agent import evaluer_mesures_capteur
from app.agents.drone_ia_agent import ESPECES_VALIDES, agreger_especes_observees, classifier_image_unique
from app.agents.fusion_agent import fusionner_diagnostics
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
    """Interroge l'Agent SoilGrids pour les coordonnées données. Ne touche à aucune
    base de données — appel HTTP externe pur (voir agents/soilgrids_agent.py)."""
    try:
        return await query_soilgrids(lat, lon)
    except SoilGridsError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/fusion")
async def post_diagnostic_fusion(payload: FusionDiagnosticRequest) -> dict:
    """Appelle l'Agent SoilGrids (coordonnées) et l'Agent Pédologique (test manuel),
    puis les fait arbitrer par l'Agent de fusion. Ne touche à la base de données que
    si `zone_id` est fourni (persistance dans `diagnostics`) — omis, aucune écriture.

    Dégrade proprement si SoilGrids est indisponible (timeout/erreur réseau) : la
    fusion se poursuit avec les sources restantes plutôt que d'échouer entièrement —
    l'échec est reporté dans "erreurs", pas masqué."""

    erreurs: dict[str, str] = {}

    try:
        soilgrids_result = await query_soilgrids(payload.lat, payload.lon)
    except SoilGridsError as exc:
        soilgrids_result = None
        erreurs["soilgrids"] = str(exc)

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

    # TÂCHE 1 (audit 2026-09-16) : ce chemin n'a jamais transmis de vraie image (le
    # champ drone_ia_graine ne fixait qu'une graine aléatoire pour un stub désormais
    # retiré) — classifier_image_unique(None) renvoie donc systématiquement
    # "modele_non_disponible" tant que ce flux ne reçoit pas une vraie image. Voir
    # agents/drone_ia_agent.py pour le détail de ce changement de comportement assumé.
    drone_ia_result = classifier_image_unique(None) if payload.simuler_drone_ia else None
    if payload.especes_observees:
        inconnues = {o.espece for o in payload.especes_observees if o.espece not in ESPECES_VALIDES}
        if inconnues:
            raise HTTPException(status_code=422, detail=f"Espèces inconnues : {inconnues}")
        drone_ia_result = agreger_especes_observees([o.model_dump() for o in payload.especes_observees])

    fusion_result = fusionner_diagnostics({
        "drone_ia": drone_ia_result,
        "soilgrids": soilgrids_result,
        "pedologique": pedologique_result,
        "capteur": capteur_result,
    })

    diagnostic_id = None
    if payload.zone_id is not None:
        soilgrids_texture = (soilgrids_result or {}).get("texture", {})
        npk = (capteur_result or {}).get("npk_indicatif", {})
        valeurs = dict(
            texture_argile=soilgrids_texture.get("argile_pct"),
            texture_sable=soilgrids_texture.get("sable_pct"),
            texture_limon=soilgrids_texture.get("limon_pct"),
            ph=(capteur_result or {}).get("mesures", {}).get("ph") or (soilgrids_result or {}).get("ph"),
            azote=npk.get("azote_mg_kg", {}).get("valeur"),
            phosphore=npk.get("phosphore_mg_kg", {}).get("valeur"),
            potassium=npk.get("potassium_mg_kg", {}).get("valeur"),
            conductivite_electrique=(capteur_result or {}).get("mesures", {}).get("conductivite_electrique_ms_cm"),
            # Toujours True des que le capteur a fourni des mesures : N-P-K brut,
            # jamais une dose validee (voir models.py / capteur_agent.py).
            npk_indicatif_non_valide=capteur_result is not None,
            sources_json={
                "etape": "fusion",
                "drone_ia": drone_ia_result,
                "soilgrids": soilgrids_result,
                "pedologique": pedologique_result,
                "capteur": capteur_result,
                "fusion": fusion_result,
            },
            niveau_confiance=fusion_result["niveau_confiance_final"],
        )
        async with obtenir_session() as db:
            diagnostic = await db.get(Diagnostic, payload.diagnostic_id) if payload.diagnostic_id else None
            if diagnostic is not None and diagnostic.zone_id == payload.zone_id:
                # Complète le diagnostic initial (créé à l'ouverture de l'analyse) : une valeur
                # absente de cette fusion n'écrase pas celle déjà enregistrée.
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
        "soilgrids": soilgrids_result,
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
