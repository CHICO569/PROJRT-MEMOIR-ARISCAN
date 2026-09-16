"""Agent Fertilisation et Amendement — méthodologie AgriScan+, sections 7.2 et 6.11.

Règle de prudence méthodologique (impérative, section 7.2/6.11) : les mesures N-P-K
du capteur 8-en-1 ne sont utilisées comme données quantitatives que si leur fiabilité
est validée. L'Agent Capteur (capteur_agent.py) marque aujourd'hui systématiquement
ces valeurs "indicatif_non_valide": true (pas de calibration validée) — dès qu'une
seule des 3 valeurs N/P/K porte ce flag, cet agent NE calcule PAS de dose chiffrée et
retourne une recommandation qualitative avec la mention exacte demandée :
"recommandation quantitative non validée — analyse complémentaire recommandée".

Le calcul quantitatif (déficit = besoin culture − disponibilité sol) est néanmoins
implémenté ci-dessous pour le jour où une calibration validée existera — sans ça,
cette branche ne serait jamais testable ni prête. Tant que indicatif_non_valide reste
vrai, elle n'est jamais empruntée en pratique.

Conversion concentration (mg/kg) -> disponibilité (kg/ha), choix pragmatique à
valider : hypothèses par défaut densité apparente du sol = 1400 kg/m³, profondeur de
sol exploitée par les racines = 0.20 m (horizon 0-20cm, cohérent avec la couche
SoilGrids 0-5cm utilisée mais volontairement plus large pour représenter la zone
d'enracinement réelle plutôt que la seule couche de surface analysée). Formule
standard d'agronomie :
    disponibilite_kg_ha = concentration_mg_kg * profondeur_m * densite_kg_m3 * 0.01
"""

from app.agents.cultures_reference import CULTURES

DENSITE_APPARENTE_KG_M3 = 1400
PROFONDEUR_RACINAIRE_M = 0.20

MENTION_NON_VALIDE = "recommandation quantitative non validée — analyse complémentaire recommandée"


def _mg_kg_vers_kg_ha(concentration_mg_kg: float) -> float:
    return round(concentration_mg_kg * PROFONDEUR_RACINAIRE_M * DENSITE_APPARENTE_KG_M3 * 0.01, 1)


def calculer_fertilisation(culture: str, npk_disponible: dict | None = None) -> dict:
    """npk_disponible : format produit par capteur_agent.py, ex.
    {"azote_mg_kg": {"valeur": 40, "indicatif_non_valide": True}, "phosphore_mg_kg": ..., "potassium_mg_kg": ...}
    ou None si aucune mesure capteur disponible."""

    if culture not in CULTURES:
        raise ValueError(f"Culture inconnue du référentiel : {culture!r}")

    besoin_kg_ha = CULTURES[culture]["besoin_npk_kg_ha"]

    npk_disponible = npk_disponible or {}
    champs = {
        "azote": npk_disponible.get("azote_mg_kg"),
        "phosphore": npk_disponible.get("phosphore_mg_kg"),
        "potassium": npk_disponible.get("potassium_mg_kg"),
    }

    non_valide_ou_absent = any(
        champ is None or champ.get("valeur") is None or champ.get("indicatif_non_valide", True)
        for champ in champs.values()
    )

    if non_valide_ou_absent:
        return {
            "source": "fertilisation",
            "culture": culture,
            "type_recommandation": "qualitative",
            "mention": MENTION_NON_VALIDE,
            "besoin_indicatif_kg_ha": besoin_kg_ha,
            "niveau_confiance": "faible",
        }

    # Branche quantitative — non atteignable tant que capteur_agent.py force
    # indicatif_non_valide=True pour toutes les mesures N-P-K (voir docstring).
    deficits_kg_ha = {}
    for nutriment, champ in champs.items():
        disponibilite = _mg_kg_vers_kg_ha(champ["valeur"])
        deficit = round(besoin_kg_ha[nutriment] - disponibilite, 1)
        deficits_kg_ha[nutriment] = {
            "besoin_kg_ha": besoin_kg_ha[nutriment],
            "disponibilite_estimee_kg_ha": disponibilite,
            "deficit_kg_ha": max(deficit, 0),
        }

    return {
        "source": "fertilisation",
        "culture": culture,
        "type_recommandation": "quantitative",
        "deficits_kg_ha": deficits_kg_ha,
        "niveau_confiance": "moyen",
    }
