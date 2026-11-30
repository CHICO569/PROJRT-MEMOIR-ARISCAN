"""Client HTTP partagé pour les appels Mistral (embeddings + chat) : la connexion TLS est
réutilisée entre les requêtes au lieu d'être renégociée à chaque appel."""

import asyncio

import httpx

_client: httpx.AsyncClient | None = None
_client_loop: asyncio.AbstractEventLoop | None = None


def obtenir_client_http() -> httpx.AsyncClient:
    global _client, _client_loop
    boucle = asyncio.get_running_loop()
    if _client is None or _client.is_closed or _client_loop is not boucle:
        _client = httpx.AsyncClient(
            timeout=30.0,
            limits=httpx.Limits(max_keepalive_connections=10, keepalive_expiry=60.0),
        )
        _client_loop = boucle
    return _client
