from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.config import settings
from app.database import DatabaseIndisponibleError
from app.routers import diagnostic, itk, parcelles, savoirs

app = FastAPI(title="AgriScan+ API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# La connexion Supabase n'est pas encore confirmée stable (nouveau compte en cours
# de configuration) — ces deux handlers transforment une DB absente/injoignable en
# réponse HTTP claire ("DB non connectée") plutôt qu'un 500 générique avec traceback,
# pour qu'on sache immédiatement d'où vient un échec une fois la DB réglée.
@app.exception_handler(DatabaseIndisponibleError)
async def db_non_configuree_handler(request: Request, exc: DatabaseIndisponibleError) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": f"DB non connectée : {exc}"})


async def _db_injoignable_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={"detail": f"DB non connectée : impossible de joindre la base de données ({exc.__class__.__name__}: {exc})"},
    )


# Deux familles d'erreurs distinctes observées en pratique pour une DB injoignable :
# - SQLAlchemyError : erreurs remontées par SQLAlchemy une fois une connexion établie
#   (requête invalide, timeout de statement, etc.).
# - OSError (dont socket.gaierror, ConnectionRefusedError) : échec au niveau de la
#   résolution DNS / connexion réseau elle-même, levé par asyncpg/asyncio AVANT que
#   SQLAlchemy n'ait l'occasion de l'envelopper — cas réel rencontré en testant avec
#   un hôte Supabase invalide, à ne pas laisser remonter en 500 générique.
app.add_exception_handler(SQLAlchemyError, _db_injoignable_handler)
app.add_exception_handler(OSError, _db_injoignable_handler)

app.include_router(parcelles.router)
app.include_router(savoirs.router)
app.include_router(diagnostic.router)
app.include_router(itk.router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
