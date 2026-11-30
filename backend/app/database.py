from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import settings


class Base(DeclarativeBase):
    pass


class DatabaseIndisponibleError(RuntimeError):
    """DATABASE_URL absent/vide — levée volontairement (pas une erreur de connexion
    réseau) pour que main.py puisse la distinguer et répondre clairement "DB non
    connectée" plutôt qu'un 500 générique. Voir aussi sqlalchemy.exc.OperationalError,
    géré séparément dans main.py pour le cas "configuré mais injoignable"."""


_engine: AsyncEngine | None = None
_session_factory: async_sessionmaker[AsyncSession] | None = None


def _get_engine() -> AsyncEngine:
    """Crée le moteur SQLAlchemy à la demande, seulement quand une route qui en a
    réellement besoin est appelée — pas au démarrage de l'app. Permet de faire tourner
    des routes sans base de données (ex. /api/diagnostic/soilgrids) sans DATABASE_URL."""
    global _engine
    if _engine is None:
        if not settings.database_url:
            raise DatabaseIndisponibleError(
                "DATABASE_URL n'est pas configuré (.env) — nécessaire pour toute route "
                "qui touche la base de données."
            )
        # Le pooler Supabase en mode "Transaction" (port 6543) ne supporte pas les
        # prepared statements réutilisés par asyncpg — on les désactive dans ce cas.
        # En connexion directe (port 5432), ce paramètre n'est pas nécessaire.
        connect_args = {}
        if ":6543" in settings.database_url:
            connect_args["statement_cache_size"] = 0
        _engine = create_async_engine(
            settings.database_url,
            echo=False,
            pool_pre_ping=True,
            pool_recycle=300,
            connect_args=connect_args,
        )
    return _engine


def _get_session_factory() -> async_sessionmaker[AsyncSession]:
    global _session_factory
    if _session_factory is None:
        _session_factory = async_sessionmaker(_get_engine(), expire_on_commit=False)
    return _session_factory


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with _get_session_factory()() as session:
        yield session


def obtenir_session() -> AsyncSession:
    """Session à la demande, hors du système Depends de FastAPI — pour les routes où
    la persistance est OPTIONNELLE selon les champs reçus (ex. POST /api/diagnostic/fusion
    et POST /api/itk : ne touchent la DB que si un zone_id est fourni). `Depends(get_db)`
    forcerait une dépendance DB systématique même quand l'appelant ne veut pas persister.
    Usage : `async with obtenir_session() as db: ...`."""
    return _get_session_factory()()
