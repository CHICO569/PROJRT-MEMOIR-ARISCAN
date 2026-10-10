import json
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db, obtenir_session
from app.agents.drone_ia_agent import ESPECES_VALIDES, traiter_batch_images
from app.services.drone_inference_service import modele_disponible
from app.models import ZoneHomogene

router = APIRouter(prefix="/api/parcelles", tags=["drone"])


async def _traiter_en_tache_de_fond(parcelle_id: uuid.UUID, images_avec_coords: list[dict]) -> None:
    """Exécuté par BackgroundTasks (après la réponse HTTP) — ouvre sa propre session
    DB, ne peut pas réutiliser celle (fermée) de la requête initiale. Pas de Celery :
    le volume attendu (quelques dizaines d'images par vol) ne le justifie pas pour un
    MVP — à revoir si un vrai usage terrain montre un temps de traitement excessif."""
    async with obtenir_session() as db:
        await traiter_batch_images(db, parcelle_id, images_avec_coords)


@router.post("/{parcelle_id}/drone/images")
async def upload_images_drone(
    parcelle_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    images: list[UploadFile] = File(...),
    coords: str = Form(..., description='JSON: [{"lat":.., "lon":..}, ...], même ordre que images'),
    especes_manuelles: str | None = Form(
        None, description='JSON optionnel: [str|null, ...], même ordre que images — mode dégradé sans modèle'
    ),
) -> dict:
    """Déclenche le vrai pipeline Drone/IA (méthodologie section 6.2) : classification
    par image + clustering spatial DBSCAN -> N zones homogènes créées en DB.

    Mode dégradé (TÂCHE 1) : si aucun modèle n'est disponible (BioCLIP local ou
    HF_MODEL_ID) ET qu'au moins une image n'a pas d'espèce manuelle fournie, ne
    traite RIEN et renvoie la liste des espèces valides pour que le frontend propose
    une sélection manuelle par image, puis rappelle cet endpoint avec
    `especes_manuelles` rempli — plutôt que de traiter un lot partiellement avec des
    valeurs manquantes silencieuses."""

    try:
        coords_list: list[dict] = json.loads(coords)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=422, detail=f"coords n'est pas un JSON valide : {exc}") from exc

    if len(coords_list) != len(images):
        raise HTTPException(status_code=422, detail="coords et images doivent avoir la même longueur")

    if especes_manuelles is not None:
        try:
            manuelles_list: list[str | None] = json.loads(especes_manuelles)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=422, detail=f"especes_manuelles n'est pas un JSON valide : {exc}") from exc
        if len(manuelles_list) != len(images):
            raise HTTPException(status_code=422, detail="especes_manuelles et images doivent avoir la même longueur")
        especes_invalides = {e for e in manuelles_list if e is not None and e not in ESPECES_VALIDES}
        if especes_invalides:
            raise HTTPException(status_code=422, detail=f"Espèces inconnues : {especes_invalides}")
    else:
        manuelles_list = [None] * len(images)

    if not modele_disponible() and any(m is None for m in manuelles_list):
        return {
            "statut": "modele_non_disponible",
            "message": (
                "Aucun modèle de classification configuré. Sélectionne l'espèce pour "
                "chaque image et rappelle cet endpoint avec especes_manuelles rempli."
            ),
            "especes_disponibles": ESPECES_VALIDES,
        }

    images_avec_coords = [
        {
            "image_bytes": await img.read() if manuelle is None else None,
            "lat": coord["lat"],
            "lon": coord["lon"],
            "espece_manuelle": manuelle,
        }
        for img, coord, manuelle in zip(images, coords_list, manuelles_list)
    ]

    background_tasks.add_task(_traiter_en_tache_de_fond, parcelle_id, images_avec_coords)

    return {"statut": "traitement_lance", "nb_images": len(images)}


@router.get("/{parcelle_id}/zonage")
async def get_zonage(parcelle_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> dict:
    """Complément naturel de l'upload ci-dessus : permet au frontend de savoir si le
    traitement en arrière-plan est terminé (les zones apparaissent en DB) sans avoir
    besoin d'un système de job_id/statut dédié pour ce volume attendu."""
    resultat = await db.execute(
        select(ZoneHomogene).where(ZoneHomogene.parcelle_id == parcelle_id).order_by(ZoneHomogene.numero_zone)
    )
    zones = resultat.scalars().all()
    return {
        "zones": [
            {
                "id": str(z.id),
                "numero_zone": z.numero_zone,
                "point_mesure_lat": z.point_mesure_lat,
                "point_mesure_lon": z.point_mesure_lon,
                "classe_vegetation": z.classe_vegetation,
            }
            for z in zones
        ]
    }
