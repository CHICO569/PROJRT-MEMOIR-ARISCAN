"""Démarrage d'une analyse du sol (méthodologie 4.1 + 12) : dès l'ouverture de l'analyse,
l'app envoie la position, le backend interroge SoilGrids (1re source) et — pour un compte
réel — enregistre le résultat comme information INITIALE (parcelle + zone + diagnostic).
La fusion complétera ensuite ce même diagnostic (POST /api/diagnostic/fusion avec
`diagnostic_id`) au lieu d'en créer un second."""

import uuid
from datetime import date

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy.exc import OperationalError

from app.agents.soilgrids_agent import SoilGridsError, query_soilgrids
from app.database import DatabaseIndisponibleError, obtenir_session
from app.models import Diagnostic, Parcelle, ZoneHomogene

router = APIRouter(prefix="/api/analyse", tags=["analyse"])

SURFACE_PAR_DEFAUT_M2 = 500


class InitialiserAnalyseRequest(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    # None = pas de compte réel (mode test) : SoilGrids est interrogé mais rien n'est stocké.
    user_id: uuid.UUID | None = None
    surface_m2: float | None = Field(default=None, gt=0)


@router.post("/initialiser")
async def initialiser_analyse(payload: InitialiserAnalyseRequest) -> dict:
    erreurs: dict[str, str] = {}
    try:
        soilgrids = await query_soilgrids(payload.lat, payload.lon)
    except SoilGridsError as exc:
        soilgrids = None
        erreurs["soilgrids"] = str(exc) or "SoilGrids ne répond pas pour le moment."

    resultat: dict = {
        "soilgrids": soilgrids,
        "erreurs": erreurs,
        "enregistre": False,
        "parcelle_id": None,
        "zone_id": None,
        "diagnostic_id": None,
    }
    if payload.user_id is None:
        return resultat

    try:
        async with obtenir_session() as db:
            parcelle = Parcelle(
                user_id=payload.user_id,
                nom=f"Parcelle du {date.today().strftime('%d/%m/%Y')}",
                lat=payload.lat,
                lon=payload.lon,
                surface_m2=payload.surface_m2 or SURFACE_PAR_DEFAUT_M2,
            )
            db.add(parcelle)
            await db.flush()
            zone = ZoneHomogene(
                parcelle_id=parcelle.id, numero_zone=1,
                point_mesure_lat=payload.lat, point_mesure_lon=payload.lon,
            )
            db.add(zone)
            await db.flush()

            diagnostic_id = None
            if soilgrids is not None:
                texture = soilgrids.get("texture", {})
                diagnostic = Diagnostic(
                    zone_id=zone.id,
                    texture_argile=texture.get("argile_pct"),
                    texture_sable=texture.get("sable_pct"),
                    texture_limon=texture.get("limon_pct"),
                    ph=soilgrids.get("ph"),
                    npk_indicatif_non_valide=True,
                    sources_json={"etape": "initial", "soilgrids": soilgrids},
                    niveau_confiance=soilgrids.get("niveau_confiance"),
                )
                db.add(diagnostic)
                await db.flush()
                diagnostic_id = diagnostic.id
            await db.commit()
        resultat.update(
            enregistre=True, parcelle_id=str(parcelle.id), zone_id=str(zone.id),
            diagnostic_id=str(diagnostic_id) if diagnostic_id else None,
        )
    except (DatabaseIndisponibleError, OperationalError, OSError) as exc:
        # La base est injoignable : on garde le résultat SoilGrids pour l'utilisateur plutôt
        # que d'échouer (le diagnostic reste possible sans enregistrement).
        erreurs["base"] = f"Enregistrement impossible pour le moment ({exc.__class__.__name__})."
    return resultat
