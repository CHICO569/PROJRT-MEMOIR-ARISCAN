"""Proxy serveur pour les appels de génération de texte à l'API Mistral Chat
Completions — la clé MISTRAL_API_KEY ne doit jamais quitter le backend.

Avant ce service, AIChatPage.tsx et KnowledgePage.tsx appelaient
api.mistral.ai directement depuis le navigateur avec VITE_MISTRAL_API_KEY —
une clé "VITE_" est injectée en clair dans le bundle JS servi à tout le monde,
donc récupérable par n'importe qui via l'onglet Réseau du navigateur (abus de
quota/coûts sur la clé du projet). generer_embedding() (embeddings.py) avait
déjà le bon réflexe côté serveur ; ce module applique le même principe à la
génération de chat."""

import httpx

from app.config import settings
from app.services.http_client import obtenir_client_http

MISTRAL_CHAT_URL = "https://api.mistral.ai/v1/chat/completions"
# mistral-small-latest : x-ratelimit-limit-req-minute: 0 sur ce compte depuis le
# 2026-09-20 (quota/plan épuisé pour ce modèle précis — vérifié via curl direct sur
# l'API Mistral, pas un bug de ce proxy ; mistral-embed reste à 60 req/min, donc ce
# n'est pas la clé qui est morte). ministral-8b-latest reste autorisé (200, testé) et
# donne des réponses de qualité correcte sur des questions agronomiques — basculé ici
# en attendant que l'utilisateur vérifie le quota sur console.mistral.ai.
MISTRAL_CHAT_MODEL = "ministral-8b-latest"


class ChatIndisponibleError(RuntimeError):
    """MISTRAL_API_KEY absent — même distinction que EmbeddingIndisponibleError."""


class ChatError(Exception):
    """Erreur réseau/HTTP lors de l'appel à l'API Mistral Chat Completions."""


async def generer_reponse_chat(
    messages: list[dict], *, json_object: bool = False, timeout: float = 30.0
) -> str:
    if not settings.mistral_api_key:
        raise ChatIndisponibleError("MISTRAL_API_KEY n'est pas configuré (.env).")

    # frequency_penalty : atténue un mode d'échec réel trouvé en testant le wolof (4e
    # revue AgriBot, 2026-09-25) — ministral-8b-latest part parfois en boucle sur un
    # seul mot ("yuññu yuññu yuññu..." répété des dizaines de fois), surtout observé
    # sur cette langue à faibles ressources pour ce modèle. Ne garantit pas d'éliminer
    # le problème (d'où le garde-fou déterministe côté agribot.py, voir
    # agribot_postcontrole.py::contient_repetition_suspecte), mais réduit le risque
    # sans coût pour le français.
    payload: dict = {"model": MISTRAL_CHAT_MODEL, "messages": messages, "frequency_penalty": 0.4}
    if json_object:
        payload["response_format"] = {"type": "json_object"}

    try:
        response = await obtenir_client_http().post(
            MISTRAL_CHAT_URL,
            headers={"Authorization": f"Bearer {settings.mistral_api_key}"},
            json=payload,
            timeout=timeout,
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise ChatError(f"Échec de l'appel à l'API Mistral Chat Completions : {exc}") from exc

    data = response.json()
    try:
        return data["choices"][0]["message"]["content"]
    except (KeyError, IndexError) as exc:
        raise ChatError(f"Réponse Mistral Chat inattendue : {data}") from exc
