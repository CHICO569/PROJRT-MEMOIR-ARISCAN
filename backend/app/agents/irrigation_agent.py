"""Agent Irrigation — méthodologie AgriScan+, section 7.3.

ETc = ET0 × Kc
besoin_net = ETc − pluie_efficace − réserve_utile_disponible (clampé à 0 : on ne
    demande jamais un volume négatif, un excédent de pluie/réserve ne "rembourse"
    pas les jours suivants dans ce modèle journalier simplifié)
besoin_brut = besoin_net / efficience

Choix méthodologique — ET0 : la méthodologie mentionne "FAO Penman-Monteith
(FAO Irrigation and Drainage Paper 56)". Plutôt que ré-implémenter à la main
l'équation complète de Penman-Monteith (qui demande rayonnement solaire, vent à 2m,
pente de la courbe de pression de vapeur saturante, constante psychrométrique... —
source d'erreurs de formule difficiles à valider sans instrumentation météo locale),
on utilise la variable "et0_fao_evapotranspiration" fournie directement par
l'API Open-Meteo, qui calcule déjà ET0 selon FAO-56 Penman-Monteith à partir de ses
propres données météo. C'est un choix pragmatique à valider : plus fiable qu'une
réimplémentation maison, mais dépend de la qualité du modèle météo d'Open-Meteo pour
la zone (résolution grille, pas forcément une station locale).

Choix méthodologique — pluie efficace : toute la pluie tombée ne s'infiltre pas
(ruissellement, évaporation immédiate). On applique un facteur d'efficacité de 0.7
(70% de la pluie brute est considérée "efficace") — valeur courante en agronomie pour
un sol à pente faible, à affiner par type de sol/pente réelle de la parcelle.

Choix méthodologique — réserve utile : dérivée de la texture du diagnostic fusionné
via RESERVE_UTILE_MM_PAR_10CM ci-dessous — valeurs indicatives de la littérature
pédologique standard (plages usuelles de capacité au champ moins point de
flétrissement permanent par classe texturale, type tables de pédotransfert
Saxton & Rawls / annexes FAO-56), PAS des mesures locales : à calibrer sur les sols
réels du bassin arachidier. Le calcul tient compte de la profondeur racinaire réelle
(paramètre `profondeur_racinaire_m`, défaut 20cm) plutôt que d'un forfait fixe par
texture indépendant de la profondeur — voir _calculer_reserve_utile_mm.

Ancienne version (à ignorer) : ce module utilisait auparavant
cultures_reference.RESERVE_UTILE_MM_PAR_TEXTURE, des valeurs fixes par texture (dont
2mm pour "sableux") calées pour reproduire exactement l'exemple chiffré de la
méthodologie (section 13), sans source pédologique réelle. Remplacé ici par des
valeurs sourcées ; la table de cultures_reference.py n'a pas été supprimée (fichier
non modifié à la demande, en attente de relecture) mais n'est plus utilisée par cet
agent. Conséquence attendue : calculer_besoin_irrigation() ne reproduit plus la
valeur "2mm" de l'exemple méthodologique pour une texture sableuse à 20cm de
profondeur (elle donnera désormais RESERVE_UTILE_MM_PAR_10CM["sableux"] * 2 = 14mm) —
ce n'est pas une régression : l'ancienne valeur de 2mm n'était qu'un nombre d'exemple
donné tel quel par la méthodologie, pas une valeur calibrée à reproduire. Le calcul
pur _calculer_bilan_hydrique() reste testé et validé indépendamment avec reserve_utile_mm=2
fourni explicitement (voir tests) : seule la dérivation automatique depuis la texture
change.

Efficience par défaut = 0.9 (goutte-à-goutte), comme dans l'exemple chiffré de la
méthodologie (section 13) — ajustable via paramètre pour d'autres systèmes
d'irrigation (aspersion ~0.75, gravitaire ~0.6).
"""

import httpx

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
FACTEUR_EFFICACITE_PLUIE = 0.7
EFFICIENCE_DEFAUT = 0.9
PROFONDEUR_RACINAIRE_M_DEFAUT = 0.20

# Réserve utile en eau, en mm par 10cm de profondeur de sol, par classe de texture.
# Valeurs = milieu de la plage usuelle indiquée par la littérature pédologique
# standard (capacité au champ - point de flétrissement permanent) :
#   sableux            6-8 mm/10cm   -> 7
#   sablo-limoneux     10-12 mm/10cm -> 11
#   limoneux           14-18 mm/10cm -> 16
#   limono-argileux    16-20 mm/10cm -> 18
#   argileux           18-22 mm/10cm -> 20
# "sablo-argileux" (classe produite par fusion_agent._classifier_texture_depuis_pourcentages,
# qui ne fait pas partie des 5 classes ci-dessus) est rattaché à "limono-argileux" par
# défaut, faute d'une plage dédiée dans la source — choix d'approximation à confirmer,
# pas une valeur directement sourcée comme les 5 autres.
RESERVE_UTILE_MM_PAR_10CM: dict[str, float] = {
    "sableux": 7.0,
    "sablo-limoneux": 11.0,
    "limoneux": 16.0,
    "sablo-argileux": 18.0,  # approximation via "limono-argileux", voir note ci-dessus
    "argileux": 20.0,
}
RESERVE_UTILE_MM_PAR_10CM_DEFAUT = 11.0  # texture inconnue : valeur médiane prudente (sablo-limoneux)


def _calculer_reserve_utile_mm(texture_finale: str | None, profondeur_racinaire_m: float) -> float:
    """mm disponibles sur toute la profondeur racinaire, pas seulement par 10cm —
    dépend donc explicitement de la profondeur, contrairement à l'ancien forfait fixe."""
    valeur_par_10cm = RESERVE_UTILE_MM_PAR_10CM.get(texture_finale, RESERVE_UTILE_MM_PAR_10CM_DEFAUT)
    return round(valeur_par_10cm * (profondeur_racinaire_m * 100 / 10), 2)


class OpenMeteoError(Exception):
    """Erreur réseau/HTTP lors de l'appel à Open-Meteo."""


def _calculer_bilan_hydrique(
    et0_mm: float,
    kc: float,
    pluie_brute_mm: float,
    reserve_utile_mm: float,
    surface_m2: float,
    efficience: float = EFFICIENCE_DEFAUT,
    facteur_efficacite_pluie: float = FACTEUR_EFFICACITE_PLUIE,
) -> dict:
    """Fonction pure (pas d'appel réseau) — isolée pour être testable directement
    contre l'exemple chiffré de la méthodologie, indépendamment de la météo du jour."""

    etc_mm = round(et0_mm * kc, 2)
    pluie_efficace_mm = round(pluie_brute_mm * facteur_efficacite_pluie, 2)
    besoin_net_mm = max(round(etc_mm - pluie_efficace_mm - reserve_utile_mm, 2), 0.0)
    besoin_brut_mm = round(besoin_net_mm / efficience, 2)

    return {
        "et0_mm": et0_mm,
        "kc": kc,
        "etc_mm": etc_mm,
        "pluie_brute_mm": pluie_brute_mm,
        "pluie_efficace_mm": pluie_efficace_mm,
        "reserve_utile_mm": reserve_utile_mm,
        "besoin_net_mm": besoin_net_mm,
        "besoin_brut_mm": besoin_brut_mm,
        "volume_net_l": round(besoin_net_mm * surface_m2, 0),
        "volume_brut_l": round(besoin_brut_mm * surface_m2, 0),
        "efficience": efficience,
    }


async def _query_open_meteo_et0_pluie(lat: float, lon: float, *, timeout: float = 30.0) -> tuple[float, float]:
    params = {
        "latitude": lat,
        "longitude": lon,
        "daily": "et0_fao_evapotranspiration,precipitation_sum",
        "timezone": "auto",
        "forecast_days": 1,
    }
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(OPEN_METEO_URL, params=params)
            response.raise_for_status()
    except httpx.HTTPError as exc:
        raise OpenMeteoError(f"Échec de l'appel à Open-Meteo : {exc}") from exc

    data = response.json()
    try:
        et0 = data["daily"]["et0_fao_evapotranspiration"][0]
        pluie = data["daily"]["precipitation_sum"][0]
    except (KeyError, IndexError) as exc:
        raise OpenMeteoError(f"Réponse Open-Meteo inattendue : {data}") from exc

    if et0 is None or pluie is None:
        raise OpenMeteoError("Open-Meteo n'a pas fourni de valeur ET0/pluie pour ce jour/lieu")

    return float(et0), float(pluie)


async def calculer_besoin_irrigation(
    lat: float,
    lon: float,
    kc: float,
    texture_finale: str | None,
    surface_m2: float,
    efficience: float = EFFICIENCE_DEFAUT,
    profondeur_racinaire_m: float = PROFONDEUR_RACINAIRE_M_DEFAUT,
) -> dict:
    """Version réelle : appelle Open-Meteo pour ET0/pluie du jour, dérive la réserve
    utile de la texture du diagnostic fusionné et de la profondeur racinaire, puis
    applique le bilan hydrique."""

    et0_mm, pluie_brute_mm = await _query_open_meteo_et0_pluie(lat, lon)
    reserve_utile_mm = _calculer_reserve_utile_mm(texture_finale, profondeur_racinaire_m)

    resultat = _calculer_bilan_hydrique(
        et0_mm, kc, pluie_brute_mm, reserve_utile_mm, surface_m2, efficience
    )
    resultat["source"] = "irrigation"
    resultat["texture_utilisee"] = texture_finale
    resultat["profondeur_racinaire_m"] = profondeur_racinaire_m
    resultat["niveau_confiance"] = "moyen" if texture_finale is not None else "faible"
    return resultat
