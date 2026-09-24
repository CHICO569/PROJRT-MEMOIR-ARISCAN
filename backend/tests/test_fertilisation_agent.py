"""Tests de l'Agent Fertilisation (méthodologie sections 6.11/7.2, TÂCHE 3) — règle de
prudence impérative : aucune dose chiffrée si la fiabilité des mesures N-P-K du
capteur 8-en-1 n'est pas validée.
"""

from app.agents.fertilisation_agent import MENTION_NON_VALIDE, calculer_fertilisation


def test_aucune_dose_si_npk_indicatif_non_valide():
    npk = {
        "azote_mg_kg": {"valeur": 40, "indicatif_non_valide": True},
        "phosphore_mg_kg": {"valeur": 20, "indicatif_non_valide": True},
        "potassium_mg_kg": {"valeur": 30, "indicatif_non_valide": True},
    }
    resultat = calculer_fertilisation("arachide", npk)

    assert resultat["type_recommandation"] == "qualitative"
    assert resultat["mention"] == MENTION_NON_VALIDE
    assert "deficits_kg_ha" not in resultat


def test_aucune_dose_si_npk_absent():
    """Pas de mesure capteur du tout (npk_disponible=None) -> même prudence, jamais
    une dose fabriquée par défaut."""
    resultat = calculer_fertilisation("arachide", None)

    assert resultat["type_recommandation"] == "qualitative"
    assert resultat["mention"] == MENTION_NON_VALIDE


def test_une_seule_valeur_non_valide_suffit_a_bloquer_la_dose():
    """Même si N et P sont valides, K non validé doit suffire à bloquer toute la
    recommandation quantitative — la prudence porte sur l'ensemble N-P-K, pas
    nutriment par nutriment (section 7.2 : "les mesures N-P-K... ne sont utilisées...
    que si leur fiabilité est validée", au pluriel indivisible)."""
    npk = {
        "azote_mg_kg": {"valeur": 40, "indicatif_non_valide": False},
        "phosphore_mg_kg": {"valeur": 20, "indicatif_non_valide": False},
        "potassium_mg_kg": {"valeur": 30, "indicatif_non_valide": True},
    }
    resultat = calculer_fertilisation("arachide", npk)

    assert resultat["type_recommandation"] == "qualitative"


def test_dose_quantitative_si_toutes_les_valeurs_validees():
    """Cas non atteignable en pratique aujourd'hui (capteur_agent.py force toujours
    indicatif_non_valide=True) mais doit rester correct pour le jour où une
    calibration validée existera (voir docstring fertilisation_agent.py)."""
    npk = {
        "azote_mg_kg": {"valeur": 40, "indicatif_non_valide": False},
        "phosphore_mg_kg": {"valeur": 20, "indicatif_non_valide": False},
        "potassium_mg_kg": {"valeur": 30, "indicatif_non_valide": False},
    }
    resultat = calculer_fertilisation("arachide", npk)

    assert resultat["type_recommandation"] == "quantitative"
    assert "deficits_kg_ha" in resultat
    assert set(resultat["deficits_kg_ha"].keys()) == {"azote", "phosphore", "potassium"}
