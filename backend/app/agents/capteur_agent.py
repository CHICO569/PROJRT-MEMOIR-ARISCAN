"""Agent Capteur — méthodologie AgriScan+, section 5.3.

Rôle : reçoit les mesures déjà lues sur le capteur 8-en-1 (pH, humidité, température,
azote, phosphore, potassium, conductivité électrique, luminosité), vérifie leur
plausibilité et retourne un résultat harmonisé compatible avec l'Agent de fusion.

Règle de prudence méthodologique (sections 6.11/7.2) : les mesures N-P-K du capteur
8-en-1 n'ont pas encore de calibration validée expérimentalement pour ce dispositif.
Elles sont donc toujours retournées avec un flag "indicatif_non_valide": true — jamais
présentées comme une donnée quantitative fiable pour un calcul de dose d'engrais.

Pas de dépendance base de données ni réseau : fonction pure, ne lève jamais
d'exception sur des valeurs hors plage — elle les signale (voir "anomalies"),
conformément au principe que la plateforme doit produire un diagnostic (avec un
niveau de confiance dégradé) plutôt qu'échouer sur une lecture de terrain douteuse.
"""

# Plages plausibles (pas des plages "scientifiquement exactes" — juste de quoi
# détecter une lecture de capteur clairement aberrante : électrode mal étalonnée,
# doigt sur l'objectif de luminosité, capteur débranché, etc.)
PLAGES_PLAUSIBLES: dict[str, tuple[float, float]] = {
    "ph": (3, 10),
    "humidite_pct": (0, 100),
    "temperature_c": (0, 60),
    "azote_mg_kg": (0, 1000),
    "phosphore_mg_kg": (0, 1000),
    "potassium_mg_kg": (0, 1000),
    "conductivite_electrique_ms_cm": (0, 20),
    "luminosite_lux": (0, 150000),
}

CHAMPS_NPK = {"azote_mg_kg", "phosphore_mg_kg", "potassium_mg_kg"}


def evaluer_mesures_capteur(
    ph: float | None = None,
    humidite_pct: float | None = None,
    temperature_c: float | None = None,
    azote_mg_kg: float | None = None,
    phosphore_mg_kg: float | None = None,
    potassium_mg_kg: float | None = None,
    conductivite_electrique_ms_cm: float | None = None,
    luminosite_lux: float | None = None,
) -> dict:
    mesures_brutes = {
        "ph": ph,
        "humidite_pct": humidite_pct,
        "temperature_c": temperature_c,
        "azote_mg_kg": azote_mg_kg,
        "phosphore_mg_kg": phosphore_mg_kg,
        "potassium_mg_kg": potassium_mg_kg,
        "conductivite_electrique_ms_cm": conductivite_electrique_ms_cm,
        "luminosite_lux": luminosite_lux,
    }

    proprietes_manquantes: list[str] = []
    anomalies: list[dict] = []
    mesures_validees: dict[str, float | None] = {}

    for champ, valeur in mesures_brutes.items():
        if valeur is None:
            proprietes_manquantes.append(champ)
            mesures_validees[champ] = None
            continue

        borne_min, borne_max = PLAGES_PLAUSIBLES[champ]
        if not (borne_min <= valeur <= borne_max):
            anomalies.append({
                "champ": champ,
                "valeur_recue": valeur,
                "plage_attendue": [borne_min, borne_max],
            })
            # Valeur hors plage -> écartée du résultat exploitable, mais tracée
            # ci-dessus plutôt que silencieusement ignorée.
            mesures_validees[champ] = None
        else:
            mesures_validees[champ] = valeur

    npk_indicatif = {
        champ: {
            "valeur": mesures_validees[champ],
            # Toujours True pour l'instant, indépendamment de la plausibilité de la
            # valeur : c'est la fiabilité de calibration du capteur qui n'est pas
            # validée, pas seulement la valeur ponctuelle. À faire évoluer (ex. par
            # culture/type de sol) seulement après validation expérimentale — voir
            # méthodologie section 7.2.
            "indicatif_non_valide": True,
        }
        for champ in CHAMPS_NPK
    }

    mesures_fiables = {
        champ: valeur for champ, valeur in mesures_validees.items() if champ not in CHAMPS_NPK
    }

    total_champs = len(PLAGES_PLAUSIBLES)
    problemes = len(proprietes_manquantes) + len(anomalies)
    if problemes == 0:
        niveau_confiance = "eleve"
    elif problemes <= total_champs // 3:
        niveau_confiance = "moyen"
    else:
        niveau_confiance = "faible"

    return {
        "source": "capteur",
        "mesures": mesures_fiables,
        "npk_indicatif": npk_indicatif,
        "anomalies": anomalies,
        "proprietes_manquantes": proprietes_manquantes,
        "niveau_confiance": niveau_confiance,
    }
