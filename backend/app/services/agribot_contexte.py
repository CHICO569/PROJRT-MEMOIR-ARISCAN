"""Bloc [DONNÉES_PARCELLE] du prompt AgriBot (refonte 2026-09-24) — réutilise
exactement la requête SQL de routers/historique.py::get_dernier_diagnostic (join
parcelles→zones→diagnostics→itk), reformatée en texte étiqueté au lieu du JSON
consommé par l'UI de InteractiveMapPage.tsx. Jamais de RAG ici : ce sont des données
structurées déjà connues, pas un problème de recherche documentaire (méthodologie
section 11).

Corrigé après revue (2026-09-24, 2e passe) : en plus du texte pour le prompt, expose
maintenant des signaux structurés (fertilisation_validee, niveau_confiance) — un bug
réel a été trouvé où AgriBot donnait une dose d'engrais chiffrée alors que le contexte
disait littéralement "non validée" en toutes lettres : le prompt seul ne suffit pas
(déjà observé sur le Markdown et le conseil non sourcé), il faut un garde-fou
déterministe côté backend qui ne dépend pas du modèle pour LIRE et RESPECTER cette
information — voir routers/agribot.py."""

import re
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ITK, Diagnostic, Parcelle, ZoneHomogene

# Marqueurs indiquant que la fertilisation n'est PAS une dose validée — utilisés à la
# fois sur le texte structuré construit ici (DB) et sur resume_session (texte libre
# fourni par le frontend, voir AIChatPage.tsx::construireResumeDiagnostic, qui inclut
# la même mention littérale quand fertilisation_agent.py a répondu "qualitative").
MARQUEURS_FERTILISATION_NON_VALIDEE = ("non validée", "pas une dose validée", "indicative du capteur", "indicatives du capteur")


async def recuperer_contexte_parcelle(
    db: AsyncSession, user_id: uuid.UUID, parcelle_id: uuid.UUID | None = None
) -> dict | None:
    """Retourne {"texte": str, "niveau_confiance": str|None, "fertilisation_validee": bool}
    ou None si aucun diagnostic n'existe pour cet utilisateur (ou pour cette parcelle
    précise si `parcelle_id` est fourni — prépare un futur sélecteur multi-parcelles,
    pas encore construit côté frontend ; par défaut, la dernière parcelle analysée)."""

    conditions = [Parcelle.user_id == user_id]
    if parcelle_id:
        # Toujours filtré par user_id EN PLUS de parcelle_id (jamais parcelle_id seul)
        # — sinon un user_id A pourrait lire la parcelle d'un user_id B en devinant son id.
        conditions.append(Parcelle.id == parcelle_id)
    resultat = await db.execute(
        select(Parcelle, ZoneHomogene, Diagnostic)
        .join(ZoneHomogene, ZoneHomogene.parcelle_id == Parcelle.id)
        .join(Diagnostic, Diagnostic.zone_id == ZoneHomogene.id)
        .where(*conditions)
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

    # fertilisation_validee : True seulement si on a une preuve structurée du
    # contraire (jamais déduit par défaut) — cohérent avec la règle de prudence
    # méthodologique ("pas de dose sans validation explicite").
    fertilisation_validee = True
    if diagnostic.npk_indicatif_non_valide:
        lignes.append("N-P-K: valeurs indicatives du capteur, PAS une dose validée (règle de prudence méthodologique)")
        fertilisation_validee = False
    if itk is not None:
        lignes.append(f"Culture recommandée: {itk.culture_recommandee or 'non déterminée'}")
        if itk.fertilisation_json:
            lignes.append(f"Fertilisation: {itk.fertilisation_json}")
            if itk.fertilisation_json.get("type_recommandation") == "qualitative":
                fertilisation_validee = False
        if itk.irrigation_json:
            lignes.append(f"Irrigation: {itk.irrigation_json}")
        if itk.densite_semis_json:
            lignes.append(f"Semis: {itk.densite_semis_json}")

    return {
        "texte": "\n".join(lignes),
        "niveau_confiance": diagnostic.niveau_confiance,
        "fertilisation_validee": fertilisation_validee,
    }


def analyser_texte_parcelle(texte: str) -> dict:
    """Même analyse que recuperer_contexte_parcelle, mais sur du texte libre — utilisé
    pour resume_session (fourni par le frontend depuis le diagnostic de LA session en
    cours, jamais structuré côté backend). Best-effort par motif de texte plutôt que
    par accès structuré : c'est strictement le même texte que construireResumeDiagnostic
    produit dans AIChatPage.tsx, avec la même mention littérale en cas de fertilisation
    non validée — donc fiable en pratique, mais moins robuste qu'un vrai champ typé."""

    texte_bas = texte.lower()
    fertilisation_validee = not any(m in texte_bas for m in MARQUEURS_FERTILISATION_NON_VALIDEE)

    correspondance = re.search(r"confiance\s*:\s*([a-zéû]+)", texte_bas)
    niveau_confiance = correspondance.group(1) if correspondance else None

    return {
        "texte": f"[DONNÉES_PARCELLE] (analysée dans cette session)\n{texte}",
        "niveau_confiance": niveau_confiance,
        "fertilisation_validee": fertilisation_validee,
    }
