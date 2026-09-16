import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import SavoirAvecScore, SavoirEndogene
from app.schemas import SavoirAvecScoreRead, SavoirEndogeneCreate, SavoirEndogeneRead

router = APIRouter(prefix="/api/savoirs", tags=["savoirs"])

# NOTE : lecture uniquement depuis la vue `savoirs_avec_score` (jamais depuis la table
# savoirs_endogenes directement) dès qu'on affiche le score — le score est calculé en
# temps réel par agrégation des votes, pas une colonne stockée sur savoirs_endogenes.


@router.post("", response_model=SavoirEndogeneRead, status_code=201)
async def create_savoir(payload: SavoirEndogeneCreate, db: AsyncSession = Depends(get_db)) -> SavoirEndogene:
    """Écrit un savoir endogène dans Supabase. Si la DB n'est pas connectée
    (DATABASE_URL absent ou base injoignable), lève DatabaseIndisponibleError /
    SQLAlchemyError — traduites par main.py en réponse HTTP 503 explicite
    ("DB non connectée : ...") plutôt qu'un plantage silencieux ou un 500 générique."""
    savoir = SavoirEndogene(**payload.model_dump())
    db.add(savoir)
    await db.commit()
    await db.refresh(savoir)
    return savoir


@router.get("", response_model=list[SavoirAvecScoreRead])
async def list_savoirs(db: AsyncSession = Depends(get_db)) -> list[SavoirAvecScore]:
    result = await db.execute(select(SavoirAvecScore).order_by(SavoirAvecScore.created_at.desc()))
    return list(result.scalars().all())


@router.get("/{savoir_id}", response_model=SavoirAvecScoreRead)
async def get_savoir(savoir_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> SavoirAvecScore:
    savoir = await db.get(SavoirAvecScore, savoir_id)
    if savoir is None:
        raise HTTPException(status_code=404, detail="Savoir introuvable")
    return savoir
