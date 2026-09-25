"""Retrieval RAG pour AgriBot (méthodologie section 9/11) — interroge les deux corpus
vectorisés (savoirs_endogenes, references_institutionnelles) par similarité cosinus
et retourne les fragments les plus pertinents pour une question donnée.

Le 3e niveau de connaissance de la méthodologie ("données réelles de la parcelle")
n'est PAS géré ici : voir services/agribot_contexte.py (refonte 2026-09-24), qui
construit ce bloc à partir d'une vraie requête SQL, pas d'une recherche documentaire.

Seuil de similarité (2026-09-24, calibré puis re-testé) : avant, top-k était toujours
renvoyé même si rien n'était vraiment pertinent. Une première valeur non calibrée
(0.75) a été testée avec scripts/calibrer_seuil_rag.py sur 20 questions réelles (10
couvertes par le corpus, 10 clairement hors corpus) : les scores se séparaient
proprement à 0.8353–0.9178 (couvertes) vs 0.7641–0.8225 (non couvertes), d'où un
premier seuil recalibré à 0.83.

Re-testé ensuite sur des questions réelles hors du jeu de calibration : "Comment gérer
la fertilisation organique ?" — alors qu'un document s'appelle LITTÉRALEMENT "La
fertilisation organique en agriculture.txt" dans le corpus — ne scorait que 0.79, sous
0.83. Le signal de similarité cosinus de mistral-embed est donc plus bruité que ne le
laissait penser l'échantillon de calibration (20 questions ne couvrent pas toute la
variance réelle) : les distributions "pertinent" et "non pertinent" se chevauchent
réellement autour de 0.78–0.82, pas de seuil unique ne les sépare parfaitement.

Face à ce chevauchement réel (pas résolu en resserrant encore le seuil — cf.
resultats_calibration_seuil_rag.md pour le détail), le choix retenu privilégie le
rappel (SEUIL_SIMILARITE abaissé à 0.78, quitte à laisser passer un peu de contenu
faiblement pertinent) plutôt que la précision, PARCE QU'un 2e filet de sécurité existe
déjà en aval : routers/agribot.py::SEUIL_CONFIANCE_FORTE (0.85) force la fiabilité
affichée à "faible" + un avertissement explicite dès que la meilleure similarité
retenue est sous ce 2e seuil, plus strict. Une question mal couverte n'est donc jamais
silencieusement traitée comme fiable, même si elle passe ce premier filtre.
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ReferenceInstitutionnelle, SavoirAvecScore, SavoirEndogene

TOP_K_DEFAUT = 5
SEUIL_SIMILARITE = 0.78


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
            "zone": r.zone,
            "contenu": r.contenu,
            "similarite": round(1 - dist, 3),
        }
        for r, dist in lignes
        if (1 - dist) >= SEUIL_SIMILARITE
    ]
