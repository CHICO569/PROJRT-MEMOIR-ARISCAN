"""Agent SoilGrids — méthodologie AgriScan+, section 5.1.

Rôle : reçoit des coordonnées GPS, interroge l'API SoilGrids v2.0 (ISRIC) et
retourne une estimation pédologique harmonisée avec un niveau de confiance dépendant
du nombre de propriétés effectivement renvoyées par l'API.

Choix méthodologique — profondeurs différenciées par usage (corrige une incohérence
relevée par l'utilisateur : la version précédente interrogeait uniquement 0-5cm pour
tout, alors que fertilisation_agent.py convertit les concentrations en kg/ha sur
0-20cm de profondeur racinaire — un vrai décalage entre la couche mesurée et la
couche utilisée pour le calcul de fertilisation) :
  - Texture (argile/sable/limon) : reste sur 0-5cm. Justification : c'est la couche
    directement observable et comparable à un test pédologique manuel de surface
    (manipulation, sédimentation) réalisé par l'agriculteur sur le terrain — élargir
    la texture à 0-30cm la rendrait incohérente avec l'Agent Pédologique, qui décrit
    lui aussi une observation de surface.
  - Fertilité (pH, carbone organique, azote total, CEC) : moyenne pondérée par
    épaisseur des couches 0-5cm / 5-15cm / 15-30cm (poids 5/10/15, total 30cm),
    puisque SoilGrids v2.0 ne fournit pas nativement de couche unique "0-30cm" - c'est
    l'approximation la plus proche demandée. Se rapproche ainsi de la profondeur
    racinaire utilisée par l'Agent Fertilisation (20cm), tout en restant représentatif
    du profil 0-30cm généralement utilisé en agronomie pour les diagnostics de
    fertilité. Une couche partiellement absente (ex. 15-30cm sans donnée) est gérée en
    renormalisant les poids sur les couches disponibles, pas en excluant la propriété
    entière.
"""

import httpx

SOILGRIDS_URL = "https://rest.isric.org/soilgrids/v2.0/properties/query"

DEPTH_TEXTURE = "0-5cm"
# Poids = épaisseur en cm de chaque couche, pour une moyenne pondérée équivalente à 0-30cm.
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
    # Le facteur de conversion vers l'unité cible (ex. g/kg -> %) est fourni par
    # l'API elle-même dans unit_measure.d_factor, plutôt que codé en dur ici.
    d_factor = layer.get("unit_measure", {}).get("d_factor", 1) or 1
    return mean_raw / d_factor


def _moyenne_ponderee_0_30cm(layer: dict) -> float | None:
    """Moyenne pondérée par épaisseur sur les couches 0-5/5-15/15-30cm disponibles.
    Renormalise les poids si une couche manque plutôt que d'abandonner la propriété."""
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
    """Interroge SoilGrids v2.0 pour les coordonnées données et retourne un résultat
    harmonisé. Lève SoilGridsError en cas d'échec réseau/HTTP."""

    toutes_proprietes = list(PROPRIETES_TEXTURE.keys()) + list(PROPRIETES_FERTILITE.keys())
    params = {
        "lon": lon,
        "lat": lat,
        "property": toutes_proprietes,
        # On demande les 3 couches pour toutes les propriétés en un seul appel réseau
        # (moins coûteux que 2 requêtes) ; seules les propriétés de fertilité utilisent
        # les couches au-delà de 0-5cm, voir _moyenne_ponderee_0_30cm.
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
    elif manquantes <= total_proprietes // 3:  # jusqu'à ~2 propriétés manquantes sur 7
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
