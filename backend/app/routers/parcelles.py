import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Parcelle, ZoneHomogene
from app.schemas import ParcelleCreate, ParcelleRead, ZoneHomogeneCreate, ZoneHomogeneRead

router = APIRouter(prefix="/api/parcelles", tags=["parcelles"])


@router.post("", response_model=ParcelleRead, status_code=201)
async def create_parcelle(payload: ParcelleCreate, db: AsyncSession = Depends(get_db)) -> Parcelle:
    parcelle = Parcelle(**payload.model_dump())
    db.add(parcelle)
    await db.commit()
    await db.refresh(parcelle)
    return parcelle


@router.get("/{parcelle_id}", response_model=ParcelleRead)
async def get_parcelle(parcelle_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> Parcelle:
    parcelle = await db.get(Parcelle, parcelle_id)
    if parcelle is None:
        raise HTTPException(status_code=404, detail="Parcelle introuvable")
    return parcelle


@router.post("/zones", response_model=ZoneHomogeneRead, status_code=201)
async def create_zone(payload: ZoneHomogeneCreate, db: AsyncSession = Depends(get_db)) -> ZoneHomogene:
    """Crée une zone homogène (méthodologie section 6) — voir ZoneHomogeneCreate pour
    la limitation actuelle (mono-zone uniquement, pas de vrai zonage drone/IA)."""
    zone = ZoneHomogene(**payload.model_dump())
    db.add(zone)
    await db.commit()
    await db.refresh(zone)
    return zone
