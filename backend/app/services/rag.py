"""Retrieval RAG pour AgriBot (méthodologie section 9/11) — interroge les deux corpus
vectorisés (savoirs_endogenes, references_institutionnelles) par similarité cosinus
et retourne les fragments les plus pertinents pour une question donnée.

Le 3e niveau de connaissance de la méthodologie ("données réelles de la parcelle")
n'est PAS géré ici : voir services/agribot_contexte.py (refonte 2026-09-24), qui
construit ce bloc à partir d'une vraie requête SQL, pas d'une recherche documentaire.

Seuil de similarité (2026-09-24, calibré) : avant, top-k était toujours renvoyé même si
rien n'était vraiment pertinent. Une première valeur non calibrée (0.75) a été testée
avec scripts/calibrer_seuil_rag.py sur 20 questions réelles (10 couvertes par le
corpus, 10 clairement hors corpus — élevage, autres pays/filières) : avec
mistral-embed, TOUTES les questions hors corpus dépassaient déjà 0.75 (scores réels
0.76–0.82), donc ce seuil ne filtrait quasiment rien. Les scores mesurés se séparent
nettement : couvertes 0.8353–0.9178, non couvertes 0.7641–0.8225 — seuil recalibré à
0.83 (résultats complets dans scripts/resultats_calibration_seuil_rag.md, réutilisable
pour le mémoire).
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ReferenceInstitutionnelle, SavoirAvecScore, SavoirEndogene

TOP_K_DEFAUT = 5
SEUIL_SIMILARITE = 0.83


async def rechercher_savoirs_pertinents(
    db: AsyncSession, embedding_question: list[float], k: int = TOP_K_DEFAUT
) -> list[dict]:
    """Recherche par similarité cosinus (opérateur <=> pgvector) parmi les savoirs
    endogènes qui ont un embedding calculé. Les savoirs non validés communautairement
    sont inclus (avec leur statut_validation) plutôt que filtrés ici : c'est à AgriBot
    de restituer le niveau de validation, pas à ce module de censurer silencieusement
    — cohérent avec le principe de ne jamais masquer une incertitude (section 14).

    `embedding_question` : calculé une seule fois par l'appelant (routers/agribot.py)
    et partagé entre les deux corpus — évite un 2e appel Mistral Embeddings pour la
    même question.

    Le champ `statut_validation` reste "non_valide" par défaut pour toutes les lignes
    réelles (aucun flux d'approbation admin n'existe côté app) — le vrai signal de
    validation communautaire disponible aujourd'hui est le **score de votes** (vue
    `savoirs_avec_score`), retourné ici en plus pour qu'AgriBot puisse s'appuyer dessus
    plutôt que sur un statut jamais mis à jour en pratique."""

    distance = SavoirEndogene.embedding.cosine_distance(embedding_question)
    resultat = await db.execute(
        select(SavoirEndogene, distance.label("distance"))
        .where(SavoirEndogene.embedding.is_not(None))
        .order_by(distance)
        .limit(k)
    )
    lignes = resultat.all()

    scores = {
        s.id: s.score
        for s in (await db.execute(select(SavoirAvecScore))).scalars()
        if s.id in {s_row.id for s_row, _ in lignes}
    }

    return [
        {
            "id": str(s.id),
            "culture": s.culture,
            "zone_geo": s.zone_geo,
            "saison": s.saison,
            "probleme": s.probleme,
            "pratique": s.pratique,
            "resultat": s.resultat,
            "statut_validation": s.statut_validation,
            "score_votes": scores.get(s.id, 0),
            "similarite": round(1 - dist, 3),
        }
        for s, dist in lignes
        if (1 - dist) >= SEUIL_SIMILARITE
    ]


async def rechercher_references_pertinentes(
    db: AsyncSession, embedding_question: list[float], k: int = TOP_K_DEFAUT
) -> list[dict]:
    """Même principe que rechercher_savoirs_pertinents, sur le corpus institutionnel
    (FAO/ISRA/DAPSA). Retourne une liste vide tant qu'aucun document n'a été ingéré
    (scripts/ingest_references.py), ou si rien ne dépasse SEUIL_SIMILARITE — pas une
    erreur, juste "pas d'information fiable sur ce point"."""

    distance = ReferenceInstitutionnelle.embedding.cosine_distance(embedding_question)
    resultat = await db.execute(
        select(ReferenceInstitutionnelle, distance.label("distance"))
        .where(ReferenceInstitutionnelle.embedding.is_not(None))
        .order_by(distance)
        .limit(k)
    )
    lignes = resultat.all()

    return [
        {
            "id": str(r.id),
            "document_source": r.document_source,
            "document_titre": r.document_titre,
            "document_url": r.document_url,
            "organisme": r.organisme,
            "contenu": r.contenu,
            "similarite": round(1 - dist, 3),
        }
        for r, dist in lignes
        if (1 - dist) >= SEUIL_SIMILARITE
    ]
