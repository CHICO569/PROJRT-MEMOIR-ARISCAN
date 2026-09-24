import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import SavoirAvecScore, SavoirEndogene, SavoirVote
from app.schemas import (
    SavoirAvecScoreRead,
    SavoirEndogeneCreate,
    SavoirEndogeneRead,
    SavoirVoteCreate,
    SavoirVoteRead,
)
from app.services.embeddings import EmbeddingError, EmbeddingIndisponibleError, generer_embedding
from app.services.storage_service import MediaInvalideError, StorageUploadError, uploader_media_savoir

router = APIRouter(prefix="/api/savoirs", tags=["savoirs"])

# NOTE : lecture uniquement depuis la vue `savoirs_avec_score` (jamais depuis la table
# savoirs_endogenes directement) dès qu'on affiche le score — le score est calculé en
# temps réel par agrégation des votes, pas une colonne stockée sur savoirs_endogenes.


def _texte_pour_embedding(payload: SavoirEndogeneCreate) -> str:
    """Concatène les champs textuels utiles à la recherche sémantique (méthodologie
    section 11 : AgriBot doit pouvoir retrouver un savoir par culture/problème/
    pratique). zone_geo et saison omis : trop courts/peu discriminants seuls pour un
    embedding, déjà exploitables comme filtres classiques si besoin plus tard."""
    champs = [payload.culture, payload.probleme, payload.pratique, payload.resultat]
    return " — ".join(c for c in champs if c)


@router.post("", response_model=SavoirEndogeneRead, status_code=201)
async def create_savoir(payload: SavoirEndogeneCreate, db: AsyncSession = Depends(get_db)) -> SavoirEndogene:
    """Écrit un savoir endogène dans Supabase. Si la DB n'est pas connectée
    (DATABASE_URL absent ou base injoignable), lève DatabaseIndisponibleError /
    SQLAlchemyError — traduites par main.py en réponse HTTP 503 explicite
    ("DB non connectée : ...") plutôt qu'un plantage silencieux ou un 500 générique.

    Calcule aussi l'embedding RAG (section 11) du contenu soumis, pour que ce savoir
    soit immédiatement trouvable par AgriBot. Un échec d'embedding (MISTRAL_API_KEY
    absent, API Mistral indisponible) ne doit PAS empêcher l'enregistrement du savoir
    lui-même — le contenu reste précieux même sans recherche sémantique dessus tant
    qu'un backfill (scripts/backfill_savoirs_embeddings.py) ne l'aura pas rattrapé."""
    embedding = None
    texte = _texte_pour_embedding(payload)
    if texte:
        try:
            embedding = await generer_embedding(texte, task_type="RETRIEVAL_DOCUMENT")
        except (EmbeddingIndisponibleError, EmbeddingError):
            embedding = None

    savoir = SavoirEndogene(**payload.model_dump(), embedding=embedding)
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


@router.post("/{savoir_id}/media")
async def ajouter_media_savoir(
    savoir_id: uuid.UUID,
    photo: UploadFile | None = File(None),
    audio: UploadFile | None = File(None),
    video: UploadFile | None = File(None),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Upload optionnel de médias sur un savoir déjà créé (TÂCHE 2). Endpoint séparé
    de POST /api/savoirs plutôt qu'un seul appel multipart combiné : le formulaire
    frontend existant (SavoirsFormPage.tsx) envoie déjà du JSON pur sans fichiers —
    changer POST /api/savoirs pour exiger du multipart casserait cette soumission
    texte qui fonctionne aujourd'hui. Ce endpoint est donc pensé pour être appelé
    juste après la création (avec l'id retourné), une fois qu'une UI de sélection de
    fichiers existera côté frontend.

    Un média qui échoue à l'upload (réseau, Supabase Storage indisponible) n'empêche
    PAS les autres champs d'être sauvegardés — logué dans `erreurs`, la soumission
    elle-même reste un succès partiel plutôt qu'un échec total."""

    savoir = await db.get(SavoirEndogene, savoir_id)
    if savoir is None:
        raise HTTPException(status_code=404, detail="Savoir introuvable")

    erreurs: dict[str, str] = {}
    urls: dict[str, str] = {}

    for type_media, fichier, colonne in (("photo", photo, "photo_url"), ("audio", audio, "audio_url"), ("video", video, "video_url")):
        if fichier is None:
            continue
        try:
            contenu = await fichier.read()
            url = uploader_media_savoir(type_media, fichier.filename or type_media, contenu)
            setattr(savoir, colonne, url)
            urls[type_media] = url
        except MediaInvalideError as exc:
            erreurs[type_media] = str(exc)
        except StorageUploadError as exc:
            erreurs[type_media] = str(exc)

    if urls:
        await db.commit()
        await db.refresh(savoir)

    return {"savoir_id": str(savoir_id), "medias_ajoutes": urls, "erreurs": erreurs}


@router.post("/{savoir_id}/votes", response_model=SavoirVoteRead, status_code=201)
async def voter_savoir(
    savoir_id: uuid.UUID, payload: SavoirVoteCreate, db: AsyncSession = Depends(get_db)
) -> SavoirVote:
    """Vote de validation communautaire (méthodologie section 10.3). Upsert : un
    utilisateur qui revote sur le même savoir change son vote au lieu d'en créer un
    second — cohérent avec la contrainte unique (savoir_id, user_id) déjà posée côté
    DB (supabase/schema.sql), et avec l'usage attendu ("j'ai changé d'avis"), pas une
    erreur à renvoyer au client."""
    if savoir_id != payload.savoir_id:
        raise HTTPException(status_code=422, detail="savoir_id de l'URL et du corps de la requête ne correspondent pas")

    savoir = await db.get(SavoirEndogene, savoir_id)
    if savoir is None:
        raise HTTPException(status_code=404, detail="Savoir introuvable")

    resultat = await db.execute(
        select(SavoirVote).where(
            SavoirVote.savoir_id == savoir_id, SavoirVote.user_id == payload.user_id
        )
    )
    vote_existant = resultat.scalars().first()

    if vote_existant is not None:
        vote_existant.valeur = payload.valeur
        vote = vote_existant
    else:
        vote = SavoirVote(**payload.model_dump())
        db.add(vote)

    await db.commit()
    await db.refresh(vote)
    return vote
