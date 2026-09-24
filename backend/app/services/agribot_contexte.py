"""Bloc [DONNÉES_PARCELLE] du prompt AgriBot (refonte 2026-09-24) — réutilise
exactement la requête SQL de routers/historique.py::get_dernier_diagnostic (join
parcelles→zones→diagnostics→itk), reformatée en texte étiqueté au lieu du JSON
consommé par l'UI de InteractiveMapPage.tsx. Jamais de RAG ici : ce sont des données
structurées déjà connues, pas un problème de recherche documentaire (méthodologie
section 11)."""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ITK, Diagnostic, Parcelle, ZoneHomogene


async def recuperer_contexte_parcelle(db: AsyncSession, user_id: uuid.UUID) -> str | None:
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
        return None

    parcelle, zone, diagnostic = ligne

    itk_resultat = await db.execute(
        select(ITK).where(ITK.diagnostic_id == diagnostic.id).order_by(ITK.created_at.desc()).limit(1)
    )
    itk = itk_resultat.scalars().first()

    lignes = [
        "[DONNÉES_PARCELLE] (calculées par AgriScan+, jamais recopiées ni recalculées — cite-les telles quelles)",
        f"Parcelle: {parcelle.nom} — dernier diagnostic du {diagnostic.created_at.date().isoformat()}",
        f"Texture: argile {diagnostic.texture_argile}% / sable {diagnostic.texture_sable}% / limon {diagnostic.texture_limon}% (confiance: {diagnostic.niveau_confiance or 'inconnue'})",
    ]
    if diagnostic.ph is not None:
        lignes.append(f"pH: {diagnostic.ph}")
    if diagnostic.npk_indicatif_non_valide:
        lignes.append("N-P-K: valeurs indicatives du capteur, PAS une dose validée (règle de prudence méthodologique)")
    if itk is not None:
        lignes.append(f"Culture recommandée: {itk.culture_recommandee or 'non déterminée'}")
        if itk.fertilisation_json:
            lignes.append(f"Fertilisation: {itk.fertilisation_json}")
        if itk.irrigation_json:
            lignes.append(f"Irrigation: {itk.irrigation_json}")
        if itk.densite_semis_json:
            lignes.append(f"Semis: {itk.densite_semis_json}")

    return "\n".join(lignes)
