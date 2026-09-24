import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import ITK, Diagnostic, Parcelle, ZoneHomogene

router = APIRouter(prefix="/api/historique", tags=["historique"])


@router.get("/carte")
async def get_carte(user_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> dict:
    """Toutes les parcelles d'un utilisateur avec leurs zones, le dernier diagnostic
    et le dernier ITK de chaque zone — alimente la carte interactive réelle
    (InteractiveMapPage.tsx), qui n'affichait jusqu'ici que 3 parcelles fictives en
    dur. Pas de géométrie polygonale (pas de PostGIS, voir agriscan-agribot-rag) :
    chaque parcelle/zone n'a qu'un point (lat/lon), la carte doit donc afficher des
    marqueurs/cercles, pas des polygones réels de terrain."""

    parcelles = (
        (await db.execute(select(Parcelle).where(Parcelle.user_id == user_id)))
        .scalars()
        .all()
    )

    resultat = []
    for parcelle in parcelles:
        zones = (
            (
                await db.execute(
                    select(ZoneHomogene).where(ZoneHomogene.parcelle_id == parcelle.id)
                )
            )
            .scalars()
            .all()
        )

        zones_out = []
        for zone in zones:
            diagnostic = (
                (
                    await db.execute(
                        select(Diagnostic)
                        .where(Diagnostic.zone_id == zone.id)
                        .order_by(Diagnostic.created_at.desc())
                        .limit(1)
                    )
                )
                .scalars()
                .first()
            )

            itk = None
            if diagnostic is not None:
                itk = (
                    (
                        await db.execute(
                            select(ITK)
                            .where(ITK.diagnostic_id == diagnostic.id)
                            .order_by(ITK.created_at.desc())
                            .limit(1)
                        )
                    )
                    .scalars()
                    .first()
                )

            zones_out.append(
                {
                    "id": str(zone.id),
                    "numero_zone": zone.numero_zone,
                    "lat": zone.point_mesure_lat,
                    "lon": zone.point_mesure_lon,
                    "classe_vegetation": zone.classe_vegetation,
                    "diagnostic": None
                    if diagnostic is None
                    else {
                        "id": str(diagnostic.id),
                        "date": diagnostic.created_at.isoformat(),
                        # float() explicite : les colonnes Numeric arrivent en Decimal,
                        # que jsonable_encoder sérialise sinon en chaîne à ~20 décimales
                        # (ex. "13.599999999999999...") au lieu d'un nombre exploitable
                        # côté frontend (InteractiveMapPage.tsx).
                        "texture_argile": None if diagnostic.texture_argile is None else float(diagnostic.texture_argile),
                        "texture_sable": None if diagnostic.texture_sable is None else float(diagnostic.texture_sable),
                        "texture_limon": None if diagnostic.texture_limon is None else float(diagnostic.texture_limon),
                        "ph": None if diagnostic.ph is None else float(diagnostic.ph),
                        "niveau_confiance": diagnostic.niveau_confiance,
                        "npk_indicatif_non_valide": diagnostic.npk_indicatif_non_valide,
                    },
                    "itk": None
                    if itk is None
                    else {
                        "id": str(itk.id),
                        "culture_recommandee": itk.culture_recommandee,
                        "niveau_confiance": itk.niveau_confiance,
                    },
                }
            )

        resultat.append(
            {
                "id": str(parcelle.id),
                "nom": parcelle.nom,
                "lat": parcelle.lat,
                "lon": parcelle.lon,
                "surface_m2": float(parcelle.surface_m2),
                "zones": zones_out,
            }
        )

    return {"parcelles": resultat}


@router.get("/dernier-diagnostic")
async def get_dernier_diagnostic(user_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> dict:
    """Dernier diagnostic + ITK enregistrés pour un utilisateur (méthodologie section
    11 : AgriBot doit pouvoir s'appuyer sur les "données réelles de la parcelle", pas
    seulement le diagnostic de la session en cours — voir construireResumeDiagnostic
    dans AIChatPage.tsx qui ne couvrait jusqu'ici que la session). Retourne
    {trouve: false} si aucune parcelle/diagnostic n'existe encore pour cet
    utilisateur — pas une erreur, juste "rien à afficher"."""

    resultat = await db.execute(
        select(Parcelle, ZoneHomogene, Diagnostic)
        .join(ZoneHomogene, ZoneHomogene.parcelle_id == Parcelle.id)
        .join(Diagnostic, Diagnostic.zone_id == ZoneHomogene.id)
        .where(Parcelle.user_id == user_id)
        .order_by(Diagnostic.created_at.desc())
        .limit(1)
    )
    ligne = resultat.first()
    if ligne is None:
        return {"trouve": False}

    parcelle, zone, diagnostic = ligne

    itk_resultat = await db.execute(
        select(ITK).where(ITK.diagnostic_id == diagnostic.id).order_by(ITK.created_at.desc()).limit(1)
    )
    itk = itk_resultat.scalars().first()

    return {
        "trouve": True,
        "parcelle_nom": parcelle.nom,
        "date_diagnostic": diagnostic.created_at.isoformat(),
        # float() explicite : mêmes colonnes Numeric que /carte ci-dessus, sinon un
        # Decimal à ~20 décimales finit dans le prompt système d'AgriBot (AIChatPage.tsx
        # construireResumeDiagnostic) au lieu d'un pH lisible.
        "texture": {
            "argile_pct": None if diagnostic.texture_argile is None else float(diagnostic.texture_argile),
            "sable_pct": None if diagnostic.texture_sable is None else float(diagnostic.texture_sable),
            "limon_pct": None if diagnostic.texture_limon is None else float(diagnostic.texture_limon),
        },
        "ph": None if diagnostic.ph is None else float(diagnostic.ph),
        "niveau_confiance": diagnostic.niveau_confiance,
        "npk_indicatif_non_valide": diagnostic.npk_indicatif_non_valide,
        "itk": {
            "culture_recommandee": itk.culture_recommandee,
            "fertilisation": itk.fertilisation_json,
            "irrigation": itk.irrigation_json,
            "densite_semis": itk.densite_semis_json,
        } if itk is not None else None,
    }
