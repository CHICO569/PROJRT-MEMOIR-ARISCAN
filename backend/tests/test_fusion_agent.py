"""Tests de l'Agent de fusion et d'arbitrage (méthodologie section 5.5, TÂCHE 3).

Hiérarchie testée : Drone/IA > Pédologie > SoilGrids > Capteur. Le point
méthodologique important n'est pas "la majorité gagne" mais "la source la mieux
placée dans la hiérarchie l'emporte", même minoritaire — c'est ce que vérifient les
tests de désaccord ci-dessous.
"""

from app.agents.fusion_agent import fusionner_diagnostics


def _pedologique(classe: str, confiance: str = "eleve") -> dict:
    return {"source": "pedologique", "texture": {"classe": classe}, "niveau_confiance": confiance}


def _drone_ia(classe: str, confiance: str = "eleve") -> dict:
    return {"source": "drone_ia", "texture": {"classe": classe}, "niveau_confiance": confiance}


def _soilgrids(sable_pct: float, argile_pct: float, limon_pct: float, confiance: str = "eleve") -> dict:
    return {
        "source": "soilgrids",
        "texture": {"sable_pct": sable_pct, "argile_pct": argile_pct, "limon_pct": limon_pct},
        "niveau_confiance": confiance,
    }


def test_convergence_totale_releve_la_confiance():
    """3 sources d'accord sur "sableux" -> pas de divergence, confiance relevée d'un
    cran par rapport à la meilleure confiance individuelle (plafonnée à "eleve")."""
    resultats = {
        "drone_ia": _drone_ia("sableux", confiance="moyen"),
        "pedologique": _pedologique("sableux", confiance="eleve"),
        "soilgrids": _soilgrids(sable_pct=70, argile_pct=10, limon_pct=20, confiance="eleve"),
        "capteur": None,
    }
    resultat = fusionner_diagnostics(resultats)

    assert resultat["texture_finale"] == "sableux"
    assert resultat["divergences"] == []
    assert resultat["niveau_confiance_final"] == "eleve"


def test_desaccord_priorite_gagne_meme_minoritaire():
    """2 sources sur 3 s'accordent sur "argileux" (soilgrids + pédologie), mais
    Drone/IA (priorité la plus haute) dit "sableux" — minoritaire. La méthodologie
    (section 5.5) dit explicitement que la hiérarchie tranche, PAS un vote majoritaire
    : texture_finale doit être "sableux", la divergence doit être tracée (jamais
    masquée, section 14), et la confiance plafonnée à "moyen" au maximum."""
    resultats = {
        "drone_ia": _drone_ia("sableux", confiance="eleve"),
        "pedologique": _pedologique("argileux", confiance="eleve"),
        "soilgrids": _soilgrids(sable_pct=10, argile_pct=50, limon_pct=40, confiance="eleve"),
        "capteur": None,
    }
    resultat = fusionner_diagnostics(resultats)

    assert resultat["texture_finale"] == "sableux"  # priorité, pas majorité
    assert len(resultat["divergences"]) == 1
    assert resultat["divergences"][0]["source_retenue"] == "drone_ia"
    assert resultat["niveau_confiance_final"] == "moyen"  # plafonné malgré drone_ia="eleve"


def test_desaccord_fort_aucune_majorite_priorite_gagne_quand_meme():
    """3 sources, 3 classes différentes (aucune majorité possible) — même principe :
    la source la mieux placée (Drone/IA) tranche, la divergence liste bien les 3
    valeurs en désaccord."""
    resultats = {
        "drone_ia": _drone_ia("sableux"),
        "pedologique": _pedologique("argileux"),
        "soilgrids": _soilgrids(sable_pct=30, argile_pct=15, limon_pct=55),  # -> "limoneux"
        "capteur": None,
    }
    resultat = fusionner_diagnostics(resultats)

    assert resultat["texture_finale"] == "sableux"
    assert len(resultat["divergences"]) == 1
    valeurs = resultat["divergences"][0]["valeurs_par_source"]
    assert set(valeurs.values()) == {"sableux", "argileux", "limoneux"}
    assert resultat["niveau_confiance_final"] in {"faible", "moyen"}


def test_capteur_ne_participe_jamais_a_la_texture():
    """Le capteur 8-en-1 ne fait aucune mesure de texture par manipulation (section
    4.3) — même présent, il ne doit jamais influencer texture_finale ni
    niveau_confiance_final, seulement apparaître en contexte_secondaire."""
    resultats = {
        "drone_ia": None,
        "pedologique": _pedologique("limoneux", confiance="moyen"),
        "soilgrids": None,
        "capteur": {
            "source": "capteur",
            "mesures": {"humidite_pct": 40, "conductivite_electrique_ms_cm": 1.2},
            "niveau_confiance": "eleve",
        },
    }
    resultat = fusionner_diagnostics(resultats)

    assert resultat["texture_finale"] == "limoneux"
    assert resultat["niveau_confiance_final"] == "moyen"  # celle de pédologie seule, pas influencée par le capteur
    assert resultat["contexte_secondaire"]["humidite_pct"] == 40
