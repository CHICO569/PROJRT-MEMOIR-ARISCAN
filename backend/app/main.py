import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, OperationalError

from app.config import settings
from app.database import DatabaseIndisponibleError, obtenir_session
from app.routers import agribot, analyse, diagnostic, drone, ia, historique, itk, parcelles, savoirs
from app.services.embeddings import generer_embedding

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Chauffe : les premières connexions (TLS Mistral, base) coûtent 2 à 10 s. Elles
    # sont payées ici plutôt que par la première question d'un utilisateur. Best-effort :
    # un échec est loggué mais n'empêche pas le démarrage.
    try:
        await asyncio.wait_for(generer_embedding("chauffe", task_type="RETRIEVAL_QUERY"), timeout=5.0)
        async with obtenir_session() as db:
            await asyncio.wait_for(db.execute(text("select 1")), timeout=3.0)
    except Exception as exc:  # noqa: BLE001
        logger.error("Chauffe au démarrage échouée (embedding ou base indisponible) : %s %s", type(exc).__name__, exc)
    yield


app = FastAPI(title="AgriScan+ API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# La connexion Supabase n'est pas encore confirmée stable (nouveau compte en cours
# de configuration) — ces handlers transforment une DB absente/injoignable en
# réponse HTTP claire ("DB non connectée") plutôt qu'un 500 générique avec traceback,
# pour qu'on sache immédiatement d'où vient un échec une fois la DB réglée.
#
# IMPORTANT — distinction corrigée après un vrai test contre Supabase : une
# IntegrityError (contrainte violée, ex. clé étrangère absente) prouve au contraire
# que la DB EST connectée — la requête a été exécutée et rejetée par Postgres. La
# confondre avec "DB non connectée" (comme une première version de ce fichier le
# faisait via un handler SQLAlchemyError trop large) est trompeur : on répondait
# "DB non connectée" alors que le vrai problème était une donnée invalide envoyée par
# l'appelant. Seule OperationalError (échec de connexion/timeout au niveau SQLAlchemy)
# doit être traitée comme "DB non connectée".
@app.exception_handler(DatabaseIndisponibleError)
async def db_non_configuree_handler(request: Request, exc: DatabaseIndisponibleError) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": f"DB non connectée : {exc}"})


async def _db_injoignable_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={"detail": f"DB non connectée : impossible de joindre la base de données ({exc.__class__.__name__}: {exc})"},
    )


# OSError (dont socket.gaierror, ConnectionRefusedError) : échec au niveau de la
# résolution DNS / connexion réseau elle-même, levé par asyncpg/asyncio AVANT que
# SQLAlchemy n'ait l'occasion de l'envelopper — cas réel rencontré en testant avec
# un hôte Supabase invalide (connexion directe IPv6-only depuis un réseau IPv4).
app.add_exception_handler(OperationalError, _db_injoignable_handler)
app.add_exception_handler(OSError, _db_injoignable_handler)


@app.exception_handler(IntegrityError)
async def contrainte_violee_handler(request: Request, exc: IntegrityError) -> JSONResponse:
    """Contrainte Postgres violée (clé étrangère, unicité, check...) — la DB est bien
    connectée, c'est la donnée envoyée qui est invalide. 409, pas 503."""
    return JSONResponse(status_code=409, content={"detail": f"Contrainte de base de données violée : {exc.orig}"})

app.include_router(parcelles.router)
app.include_router(savoirs.router)
app.include_router(diagnostic.router)
app.include_router(itk.router)
app.include_router(agribot.router)
app.include_router(historique.router)
app.include_router(drone.router)
app.include_router(ia.router)
app.include_router(analyse.router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
