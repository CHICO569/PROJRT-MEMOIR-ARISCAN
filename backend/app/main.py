from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, OperationalError

from app.config import settings
from app.database import DatabaseIndisponibleError
from app.routers import agribot, diagnostic, drone, historique, itk, parcelles, savoirs

app = FastAPI(title="AgriScan+ API")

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


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
