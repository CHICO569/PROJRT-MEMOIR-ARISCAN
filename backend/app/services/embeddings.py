"""Service d'embeddings pour le RAG d'AgriBot (méthodologie section 9/11).

Utilise l'API Mistral Embeddings (mistral-embed) — bascule depuis Gemini le
2026-09-16 : le compte Google associé au projet a été banni côté API Generative
Language ("Your project has been denied access"), reproductible sur plusieurs
projets neufs, donc bloquant au niveau compte et pas contournable côté code.

mistral-embed produit des vecteurs de dimension 1024 (fixe, pas de paramètre de
réduction contrairement à Gemini) — voir EMBEDDING_DIM dans models.py et la
migration supabase/migrations/003_rag_mistral_dim.sql qui ajuste la colonne pgvector
en conséquence.
"""

import asyncio

import httpx

from app.config import settings

MAX_TENTATIVES_429 = 5

MISTRAL_EMBED_URL = "https://api.mistral.ai/v1/embeddings"
MISTRAL_EMBED_MODEL = "mistral-embed"


class EmbeddingIndisponibleError(RuntimeError):
    """MISTRAL_API_KEY absent — levée volontairement (comme DatabaseIndisponibleError
    pour DATABASE_URL) pour que l'appelant distingue "pas configuré" d'une vraie
    erreur réseau/API."""


class EmbeddingError(Exception):
    """Erreur réseau/HTTP lors de l'appel à l'API Mistral Embeddings."""


async def generer_embedding(texte: str, *, task_type: str = "RETRIEVAL_DOCUMENT", timeout: float = 30.0) -> list[float]:
    """task_type conservé dans la signature pour ne pas devoir toucher tous les
    appelants (rag.py, routers/savoirs.py, scripts/) — mistral-embed n'a pas
    d'asymétrie document/requête comme Gemini (pas de paramètre équivalent), donc
    ignoré ici, mais gardé au cas où un futur modèle Mistral l'exploiterait."""

    if not settings.mistral_api_key:
        raise EmbeddingIndisponibleError(
            "MISTRAL_API_KEY n'est pas configuré (.env) — nécessaire pour le RAG AgriBot."
        )

    payload = {"model": MISTRAL_EMBED_MODEL, "input": [texte]}

    # Retry avec backoff sur 429 uniquement : l'ingestion en masse (scripts/) enchaîne
    # des centaines d'appels, le tier gratuit Mistral a une limite de débit — sans
    # retry, tout l'import échouerait à la première limite atteinte au lieu de
    # simplement ralentir.
    for tentative in range(MAX_TENTATIVES_429):
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(
                    MISTRAL_EMBED_URL,
                    headers={"Authorization": f"Bearer {settings.mistral_api_key}"},
                    json=payload,
                )
                if response.status_code == 429 and tentative < MAX_TENTATIVES_429 - 1:
                    await asyncio.sleep(2 ** tentative)
                    continue
                response.raise_for_status()
                break
        except httpx.HTTPError as exc:
            raise EmbeddingError(f"Échec de l'appel à l'API Mistral Embeddings : {exc}") from exc

    data = response.json()
    try:
        return data["data"][0]["embedding"]
    except (KeyError, IndexError) as exc:
        raise EmbeddingError(f"Réponse Mistral Embeddings inattendue : {data}") from exc
