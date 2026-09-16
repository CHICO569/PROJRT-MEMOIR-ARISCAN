"""Agent Semis — méthodologie AgriScan+, section 7.4.

N_plants = densité_ha × surface_ha
quantité_semences = N_plants × poids_1000_graines / (1000 × taux_germination)

Réutilisation vs frontend : pages/DensityCalculatorPage.tsx contient déjà un
calculateur de densité, mais avec une logique différente et plus simple — densité
dérivée de l'espacement saisi par l'utilisateur (spacingLine × spacingPlant) et une
quantité de semences approximée par un poids fixe par plant + marge forfaitaire de
10%, sans tenir compte du taux de germination. Le référentiel CROPS du frontend
(constants.tsx) ne couvre d'ailleurs pas encore mil/sorgho/niébé (seulement riz,
tomate, arachide, oignon) et ne définit pas "seedWeightPerPlant" (toujours retombé
sur un défaut de 0.1g côté frontend). Cet agent réimplémente donc la formule
demandée par la méthodologie (PMG + taux de germination, plus rigoureuse) plutôt que
de réutiliser telle quelle la logique du frontend — à valider : faut-il à terme
faire converger les deux (le frontend pourrait consommer cet agent via l'API) ?
"""

from app.agents.cultures_reference import CULTURES


def calculer_semis(culture: str, surface_m2: float) -> dict:
    if culture not in CULTURES:
        raise ValueError(f"Culture inconnue du référentiel : {culture!r}")

    ref = CULTURES[culture]
    surface_ha = surface_m2 / 10_000

    n_plants = ref["densite_recommandee_ha"] * surface_ha
    quantite_semences_kg = (n_plants * ref["pmg_g"] / (1000 * ref["taux_germination"])) / 1000

    return {
        "source": "semis",
        "culture": culture,
        "surface_m2": surface_m2,
        "densite_recommandee_ha": ref["densite_recommandee_ha"],
        "n_plants": round(n_plants),
        "pmg_g": ref["pmg_g"],
        "taux_germination": ref["taux_germination"],
        "quantite_semences_kg": round(quantite_semences_kg, 2),
        "niveau_confiance": "moyen",  # référentiel générique, pas calibré localement (voir cultures_reference.py)
    }
