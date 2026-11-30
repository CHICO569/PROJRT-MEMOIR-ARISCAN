"""Agent iSDAsoil — méthodologie AgriScan+, section 5.1.

SOURCE PRIMAIRE de données sol distantes dans AgriScan+.

Rôle : reçoit des coordonnées GPS, interroge l'API iSDAsoil v2 (iSDA Africa) et
retourne une estimation pédologique harmonisée avec un niveau de confiance dépendant
du nombre de propriétés effectivement renvoyées par l'API.

Pourquoi iSDAsoil comme source primaire ?
  - Résolution 30 m (vs 250 m pour SoilGrids) — beaucoup plus précis à l'échelle
    parcellaire dans le bassin arachidier Kaolack-Saloum.
  - Spécifiquement calibré pour l'Afrique subsaharienne (iSDA Africa).
  - Couche 0-20cm alignée avec la profondeur racinaire de l'Agent Fertilisation.

Résultat transmis à la fusion sous la clé "soilgrids" (rôle de source satellite
principale, même hiérarchie qu'avant). SoilGrids v2.0 reste appelé en parallèle
comme source de référence/comparaison (clé "soilgrids_reference").

Authentification : JWT Bearer token.
  - Credentials ISDA_EMAIL / ISDA_PASSWORD dans .env (voir config.py).
  - Le token est récupéré à chaque appel (60 min de validité ; pas de cache pour
    rester simple à ce stade).
"""

import asyncio

import httpx

from app.config import settings

ISDA_BASE_URL = "https://api.isda-africa.com"
ISDA_LOGIN_URL = f"{ISDA_BASE_URL}/login"
ISDA_SOIL_URL = f"{ISDA_BASE_URL}/isdasoil/v2/soilproperty"

DEPTH_ISDA = "0_20"

PROPRIETES_TEXTURE = {
    "clay": "texture_argile_pct",
    "sand": "texture_sable_pct",
    "silt": "texture_limon_pct",
}
PROPRIETES_FERTILITE = {
    "ph": "ph",
    "carbon_organic": "carbone_organique_g_kg",
    "nitrogen_total": "azote_total_g_kg",
    # CEC non disponible dans iSDAsoil
}


class IsdaSoilError(Exception):
    """Erreur réseau/HTTP ou d'authentification lors de l'appel à l'API iSDAsoil."""


async def _get_isda_token(client: httpx.AsyncClient) -> str:
    """Authentifie auprès de l'API iSDAsoil et retourne le Bearer token JWT."""
    if not settings.isda_email or not settings.isda_password:
        raise IsdaSoilError(
            "Credentials iSDAsoil manquants : définir ISDA_EMAIL et ISDA_PASSWORD dans .env"
        )
    try:
        resp = await client.post(
            ISDA_LOGIN_URL,
            json={"username": settings.isda_email, "password": settings.isda_password},
        )
        resp.raise_for_status()
    except httpx.HTTPError as exc:
        raise IsdaSoilError(f"Échec de l'authentification iSDAsoil : {exc}") from exc

    token = resp.json().get("access_token")
    if not token:
        raise IsdaSoilError("Token iSDAsoil absent de la réponse de /login")
    return token


def _extraire_valeur(data: dict, prop: str) -> float | None:
    """Extrait la valeur moyenne d'une propriété depuis la réponse iSDAsoil.

    Réponse typique :
    { "property": { "<prop>": { "0_20": { "value": { "mean": 24.5 } } } } }
    """
    try:
        return float(data["property"][prop][DEPTH_ISDA]["value"]["mean"])
    except (KeyError, TypeError, ValueError):
        return None


async def _fetch_property(
    client: httpx.AsyncClient, headers: dict, lat: float, lon: float, prop: str
) -> tuple[str, dict]:
    """Récupère une propriété iSDAsoil et retourne (prop, json_réponse)."""
    resp = await client.get(
        ISDA_SOIL_URL,
        headers=headers,
        params={"lat": lat, "lon": lon, "property": prop, "depth": DEPTH_ISDA},
    )
    resp.raise_for_status()
    return prop, resp.json()


async def query_isdasoil(lat: float, lon: float, *, timeout: float = 30.0) -> dict:
    """Interroge iSDAsoil v2 pour les coordonnées données et retourne un résultat
    harmonisé. Lève IsdaSoilError en cas d'échec réseau/HTTP/auth.

    Les propriétés sont récupérées en parallèle (asyncio.gather) pour minimiser
    la latence (~200 ms/requête × 6 propriétés → ~200-400 ms au lieu de ~1,2 s)."""

    toutes_proprietes = list(PROPRIETES_TEXTURE.keys()) + list(PROPRIETES_FERTILITE.keys())

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            token = await _get_isda_token(client)
            headers = {"Authorization": f"Bearer {token}"}

            # Appels parallèles : toutes les propriétés en même temps
            resultats = await asyncio.gather(
                *[_fetch_property(client, headers, lat, lon, prop) for prop in toutes_proprietes]
            )
            raw_data: dict[str, dict] = dict(resultats)

    except httpx.HTTPError as exc:
        raise IsdaSoilError(f"Échec de l'appel à iSDAsoil : {exc}") from exc

    valeurs: dict[str, float | None] = {}
    proprietes_manquantes: list[str] = []

    for code, nom_harmonise in {**PROPRIETES_TEXTURE, **PROPRIETES_FERTILITE}.items():
        valeur = _extraire_valeur(raw_data.get(code, {}), code)
        valeurs[nom_harmonise] = round(valeur, 2) if valeur is not None else None
        if valeur is None:
            proprietes_manquantes.append(nom_harmonise)

    total_proprietes = len(PROPRIETES_TEXTURE) + len(PROPRIETES_FERTILITE)
    manquantes = len(proprietes_manquantes)
    if manquantes == 0:
        niveau_confiance = "eleve"
    elif manquantes <= total_proprietes // 3:
        niveau_confiance = "moyen"
    else:
        niveau_confiance = "faible"

    return {
        "source": "isdasoil",
        "lat": lat,
        "lon": lon,
        "profondeur_texture": "0-20cm",
        "profondeur_fertilite": "0-20cm",
        "texture": {
            "argile_pct": valeurs.get("texture_argile_pct"),
            "sable_pct": valeurs.get("texture_sable_pct"),
            "limon_pct": valeurs.get("texture_limon_pct"),
        },
        "ph": valeurs.get("ph"),
        "carbone_organique_g_kg": valeurs.get("carbone_organique_g_kg"),
        "azote_total_g_kg": valeurs.get("azote_total_g_kg"),
        "cec_cmol_kg": None,  # Non disponible dans iSDAsoil
        "proprietes_manquantes": proprietes_manquantes,
        "niveau_confiance": niveau_confiance,
    }
