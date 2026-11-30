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
MISTRAL_CHAT_MODEL = "ministral-8b-latest"
GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_CHAT_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]


class ChatIndisponibleError(RuntimeError):
    """Aucune clé LLM (GROQ_API_KEY / MISTRAL_API_KEY) configurée."""


class ChatError(Exception):
    """Erreur réseau/HTTP lors de l'appel à l'API Chat Completions."""


async def generer_reponse_chat(
    messages: list[dict], *, json_object: bool = False, timeout: float = 30.0
) -> str:
    if settings.groq_api_key:
        url = GROQ_CHAT_URL
        api_key = settings.groq_api_key
        modeles = GROQ_CHAT_MODELS
        fournisseur = "Groq"
    elif settings.mistral_api_key:
        url = MISTRAL_CHAT_URL
        api_key = settings.mistral_api_key
        modeles = [MISTRAL_CHAT_MODEL]
        fournisseur = "Mistral"
    else:
        raise ChatIndisponibleError("Ni GROQ_API_KEY ni MISTRAL_API_KEY n'est configuré (.env).")

    derniere_erreur: Exception | None = None
    for model in modeles:
        payload: dict = {
            "model": model,
            "messages": messages,
            "frequency_penalty": 0.7,
            "temperature": 0.4,
            "max_tokens": 600,
        }
        if fournisseur == "Groq" and model.startswith("openai/gpt-oss"):
            payload["reasoning_effort"] = "low"
        if json_object:
            payload["response_format"] = {"type": "json_object"}
        try:
            response = await obtenir_client_http().post(
                url,
                headers={"Authorization": f"Bearer {api_key}"},
                json=payload,
                timeout=timeout,
            )
            if response.status_code in (413, 429) and model != modeles[-1]:
                continue
            response.raise_for_status()
            data = response.json()
            contenu = (data["choices"][0]["message"].get("content") or "").strip()
            if not contenu and model != modeles[-1]:
                continue
            return contenu
        except (httpx.HTTPError, KeyError, IndexError) as exc:
            derniere_erreur = exc
            if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code in (413, 429) and model != modeles[-1]:
                continue
            break

    raise ChatError(f"Échec de l'appel à l'API {fournisseur} Chat Completions : {derniere_erreur}") from derniere_erreur
