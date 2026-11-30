"""Agent SoilGrids — méthodologie AgriScan+, section 5.1.

Rôle : reçoit des coordonnées GPS, interroge l'API SoilGrids v2.0 (ISRIC) et
retourne une estimation pédologique harmonisée avec un niveau de confiance dépendant
du nombre de propriétés effectivement renvoyées par l'API.

Rôle dans l'architecture dual-source AgriScan+ :
  - iSDAsoil (isdasoil_agent.py) : source primaire, 30 m, spécifique Afrique →
    alimente le diagnostic principal et la fusion comme source « soilgrids ».
  - SoilGrids (ce fichier) : source secondaire, 250 m, mondiale → appel en parallèle
    pour comparaison et enrichissement de sources_json. Résultat stocké sous la clé
    « soilgrids_reference » dans la réponse du routeur et dans diagnostics.sources_json.

Choix méthodologique — profondeurs :
  - Texture : couche 0-5cm (observable et comparable au test pédologique de surface).
  - Fertilité : moyenne pondérée 0-5/5-15/15-30cm (poids 5/10/15) pour se rapprocher
    de la profondeur racinaire de 20 cm de l'agent Fertilisation.
"""

import httpx

SOILGRIDS_URL = "https://rest.isric.org/soilgrids/v2.0/properties/query"

DEPTH_TEXTURE = "0-5cm"
DEPTHS_FERTILITE_POIDS: dict[str, float] = {"0-5cm": 5, "5-15cm": 10, "15-30cm": 15}

PROPRIETES_TEXTURE = {
    "clay": "texture_argile_pct",
    "sand": "texture_sable_pct",
    "silt": "texture_limon_pct",
}
PROPRIETES_FERTILITE = {
    "phh2o": "ph",
    "soc": "carbone_organique_g_kg",
    "nitrogen": "azote_total_g_kg",
    "cec": "cec_cmol_kg",
}


class SoilGridsError(Exception):
    """Erreur réseau/HTTP lors de l'appel à l'API SoilGrids (timeout, 5xx, etc.)."""


def _extract_depth_layer(layer: dict, depth_label: str) -> dict | None:
    for depth in layer.get("depths", []):
        if depth.get("label") == depth_label:
            return depth
    return None


def _valeur_convertie(layer: dict, depth_label: str) -> float | None:
    depth_layer = _extract_depth_layer(layer, depth_label)
    mean_raw = depth_layer.get("values", {}).get("mean") if depth_layer else None
    if mean_raw is None:
        return None
    d_factor = layer.get("unit_measure", {}).get("d_factor", 1) or 1
    return mean_raw / d_factor


def _moyenne_ponderee_0_30cm(layer: dict) -> float | None:
    """Moyenne pondérée par épaisseur sur les couches disponibles (renormalise si
    une couche manque plutôt que d'abandonner la propriété)."""
    valeurs_poids: list[tuple[float, float]] = []
    for depth_label, poids in DEPTHS_FERTILITE_POIDS.items():
        valeur = _valeur_convertie(layer, depth_label)
        if valeur is not None:
            valeurs_poids.append((valeur, poids))
    if not valeurs_poids:
        return None
    somme_poids = sum(poids for _, poids in valeurs_poids)
    return sum(valeur * poids for valeur, poids in valeurs_poids) / somme_poids


async def query_soilgrids(lat: float, lon: float, *, timeout: float = 30.0) -> dict:
    """Interroge SoilGrids v2.0 — utilisé comme source de référence/comparaison
    (source secondaire). Lève SoilGridsError en cas d'échec réseau/HTTP."""

    toutes_proprietes = list(PROPRIETES_TEXTURE.keys()) + list(PROPRIETES_FERTILITE.keys())
    params = {
        "lon": lon,
        "lat": lat,
        "property": toutes_proprietes,
        "depth": list(DEPTHS_FERTILITE_POIDS.keys()),
        "value": "mean",
    }

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(SOILGRIDS_URL, params=params)
            response.raise_for_status()
    except httpx.HTTPError as exc:
        raise SoilGridsError(f"Échec de l'appel à SoilGrids : {exc}") from exc

    data = response.json()
    layers = data.get("properties", {}).get("layers", [])
    layers_by_name = {layer.get("name"): layer for layer in layers}

    valeurs: dict[str, float | None] = {}
    proprietes_manquantes: list[str] = []

    for code, nom_harmonise in PROPRIETES_TEXTURE.items():
        layer = layers_by_name.get(code)
        valeur = _valeur_convertie(layer, DEPTH_TEXTURE) if layer else None
        valeurs[nom_harmonise] = round(valeur, 2) if valeur is not None else None
        if valeur is None:
            proprietes_manquantes.append(nom_harmonise)

    for code, nom_harmonise in PROPRIETES_FERTILITE.items():
        layer = layers_by_name.get(code)
        valeur = _moyenne_ponderee_0_30cm(layer) if layer else None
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
        "source": "soilgrids",
        "lat": lat,
        "lon": lon,
        "profondeur_texture": DEPTH_TEXTURE,
        "profondeur_fertilite": "0-30cm (moyenne pondérée 0-5/5-15/15-30cm)",
        "texture": {
            "argile_pct": valeurs.get("texture_argile_pct"),
            "sable_pct": valeurs.get("texture_sable_pct"),
            "limon_pct": valeurs.get("texture_limon_pct"),
        },
        "ph": valeurs.get("ph"),
        "carbone_organique_g_kg": valeurs.get("carbone_organique_g_kg"),
        "azote_total_g_kg": valeurs.get("azote_total_g_kg"),
        "cec_cmol_kg": valeurs.get("cec_cmol_kg"),
        "proprietes_manquantes": proprietes_manquantes,
        "niveau_confiance": niveau_confiance,
    }
