import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Parcelle
from app.schemas import ParcelleCreate, ParcelleRead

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
