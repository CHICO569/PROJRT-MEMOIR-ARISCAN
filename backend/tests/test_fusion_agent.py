"""Tests de l'Agent de fusion et d'arbitrage (méthodologie section 5.5, étape 2).

Deux hiérarchies : texture = test pédologique + végétation (même niveau, co-validés)
> SoilGrids ; pH/fertilité = SoilGrids > capteur. Niveau de désaccord mesuré par la
distance dans le triangle textural (< 20 faible, 20-40 modéré, > 40 fort).
"""

import pytest

from app.agents.fusion_agent import (
    TEXTURE_CENTROIDES,
    distance_texture,
    fusionner_diagnostics,
    niveau_desaccord_texture,
)


def _pedologique(classe: str, confiance: str = "eleve") -> dict:
    return {"source": "pedologique", "texture": {"classe": classe}, "niveau_confiance": confiance}


def _drone_ia(classe: str, confiance: str = "eleve") -> dict:
    return {"source": "drone_ia", "texture": {"classe": classe}, "niveau_confiance": confiance}


def _soilgrids(sable_pct: float, argile_pct: float, limon_pct: float, confiance: str = "eleve", ph=None) -> dict:
    return {
        "source": "soilgrids",
        "texture": {"sable_pct": sable_pct, "argile_pct": argile_pct, "limon_pct": limon_pct},
        "ph": ph,
        "niveau_confiance": confiance,
    }


def _capteur(ph=None, humidite=None) -> dict:
    return {"source": "capteur", "mesures": {"ph": ph, "humidite_pct": humidite}, "niveau_confiance": "eleve"}


SG_SABLEUX = dict(sable_pct=85, argile_pct=6, limon_pct=9)        # classe sableux
SG_ARGILEUX = dict(sable_pct=20, argile_pct=55, limon_pct=25)     # classe argileux
SG_LIMONEUX = dict(sable_pct=30, argile_pct=15, limon_pct=55)     # classe limoneux


# ---- Distance dans le triangle textural ----

@pytest.mark.parametrize("a, b, niveau", [
    ("sableux", "sablo-limoneux", "faible"),
    ("sablo-limoneux", "sablo-argileux", "faible"),
    ("sableux", "sablo-argileux", "modere"),
    ("limoneux", "sablo-limoneux", "modere"),
    ("sableux", "argileux", "fort"),
    ("limoneux", "argileux", "fort"),
])
def test_niveaux_de_desaccord_entre_classes(a, b, niveau):
    assert niveau_desaccord_texture(distance_texture(TEXTURE_CENTROIDES[a], TEXTURE_CENTROIDES[b])) == niveau


# ---- Texture : deux sources de terrain ----

def test_terrain_co_valide_confiance_elevee():
    r = fusionner_diagnostics({
        "pedologique": _pedologique("sableux", "moyen"),
        "drone_ia": _drone_ia("sableux_sale", "moyen"),
        "soilgrids": _soilgrids(**SG_SABLEUX),
    })
    assert r["texture_finale"] == "sableux"
    assert r["niveau_confiance_final"] == "eleve"
    assert r["divergences"] == [] and r["recommandation"] is None


def test_terrain_co_valide_l_emporte_sur_soilgrids_divergence_tracee():
    r = fusionner_diagnostics({
        "pedologique": _pedologique("sableux"),
        "drone_ia": _drone_ia("sableux"),
        "soilgrids": _soilgrids(**SG_ARGILEUX),
    })
    assert r["texture_finale"] == "sableux" and r["niveau_confiance_final"] == "eleve"
    assert r["divergences"][0]["niveau_desaccord"] == "fort"
    assert r["divergences"][0]["source_retenue"] == "pedologique"


def test_desaccord_faible_confiance_maintenue_soilgrids_departage():
    r = fusionner_diagnostics({
        "pedologique": _pedologique("sablo-limoneux", "eleve"),
        "drone_ia": _drone_ia("sableux", "eleve"),
        "soilgrids": _soilgrids(**SG_SABLEUX),
    })
    assert r["texture_finale"] == "sableux"           # la plus proche de SoilGrids
    assert r["niveau_confiance_final"] == "moyen"     # maintenue mais jamais "eleve" sans co-validation
    assert r["divergences"][0]["niveau_desaccord"] == "faible"
    assert r["recommandation"] is None


def test_desaccord_modere_soilgrids_confirme_confiance_moyenne():
    r = fusionner_diagnostics({
        "pedologique": _pedologique("limoneux"),
        "drone_ia": _drone_ia("sablo-limoneux"),
        "soilgrids": _soilgrids(**SG_LIMONEUX),
    })
    assert r["texture_finale"] == "limoneux"
    assert r["niveau_confiance_final"] == "moyen"
    assert r["divergences"][0]["niveau_desaccord"] == "modere"
    assert r["recommandation"] is None


def test_desaccord_modere_sans_confirmation_faible_et_recommandation():
    r = fusionner_diagnostics({
        "pedologique": _pedologique("limoneux"),
        "drone_ia": _drone_ia("sablo-limoneux"),
        "soilgrids": _soilgrids(**SG_ARGILEUX),
    })
    assert r["niveau_confiance_final"] == "faible"
    assert "boulette" in r["recommandation"] and "photos" in r["recommandation"]


def test_desaccord_fort_confiance_faible_recommandation_concrete():
    r = fusionner_diagnostics({
        "pedologique": _pedologique("argileux"),
        "drone_ia": _drone_ia("sableux"),
        "soilgrids": _soilgrids(**SG_ARGILEUX),
    })
    assert r["texture_finale"] == "argileux"          # SoilGrids arbitre
    assert r["niveau_confiance_final"] == "faible"
    div = r["divergences"][0]
    assert div["niveau_desaccord"] == "fort" and div["distance"] > 40
    assert "sédimentation" in div["recommandation"] and "végétation dominante" in div["recommandation"]


def test_desaccord_sans_soilgrids_source_la_plus_confiante():
    r = fusionner_diagnostics({
        "pedologique": _pedologique("argileux", "moyen"),
        "drone_ia": _drone_ia("sableux", "eleve"),
    })
    assert r["texture_finale"] == "sableux" and r["niveau_confiance_final"] == "faible"


# ---- Texture : une seule source de terrain (jamais "eleve") ----

def test_une_source_terrain_confirmee_par_soilgrids_plafonnee_a_moyen():
    r = fusionner_diagnostics({"drone_ia": _drone_ia("sableux", "eleve"), "soilgrids": _soilgrids(**SG_SABLEUX)})
    assert r["texture_finale"] == "sableux" and r["niveau_confiance_final"] == "moyen"
    r = fusionner_diagnostics({"pedologique": _pedologique("sableux", "eleve"), "soilgrids": _soilgrids(**SG_SABLEUX)})
    assert r["niveau_confiance_final"] == "moyen"


def test_une_source_terrain_l_emporte_sur_soilgrids_desaccord_fort():
    r = fusionner_diagnostics({"pedologique": _pedologique("sableux"), "soilgrids": _soilgrids(**SG_ARGILEUX)})
    assert r["texture_finale"] == "sableux"
    assert r["niveau_confiance_final"] == "faible"
    assert r["divergences"][0]["source_retenue"] == "pedologique"
    assert "SoilGrids" in r["recommandation"]


def test_soilgrids_utilise_ses_pourcentages_reels():
    # Classe "sableux" pour SoilGrids, mais point réel (66 % sable) plus proche du sablo-limoneux :
    # la distance utilise les % réels, pas le centroïde de la classe.
    r = fusionner_diagnostics({"pedologique": _pedologique("sablo-limoneux"),
                               "soilgrids": _soilgrids(sable_pct=66, argile_pct=8, limon_pct=26)})
    assert r["divergences"][0]["distance"] < 5


def test_soilgrids_seul_seulement_sans_source_terrain():
    r = fusionner_diagnostics({"soilgrids": _soilgrids(**SG_SABLEUX, confiance="eleve")})
    assert r["texture_finale"] == "sableux" and r["niveau_confiance_final"] == "moyen"
    assert "SoilGrids seul" in r["regle_appliquee"]


def test_aucune_source_texture():
    r = fusionner_diagnostics({"capteur": _capteur(ph=6.0)})
    assert r["texture_finale"] is None and r["niveau_confiance_final"] == "faible"
    assert r["recommandation"]


def test_capteur_ne_participe_jamais_a_la_texture():
    r = fusionner_diagnostics({"pedologique": _pedologique("limoneux", "moyen"), "capteur": _capteur(humidite=40)})
    assert r["texture_finale"] == "limoneux" and r["niveau_confiance_final"] == "moyen"
    assert r["contexte_secondaire"]["humidite_pct"] == 40


# ---- pH / fertilité : SoilGrids > capteur ----

def test_ph_soilgrids_prioritaire_capteur_compare():
    r = fusionner_diagnostics({"soilgrids": _soilgrids(**SG_SABLEUX, ph=6.2), "capteur": _capteur(ph=6.5)})
    assert r["ph"]["ph_final"] == 6.2 and r["ph"]["source"] == "soilgrids"
    assert r["ph"]["ph_capteur"] == 6.5 and r["ph"]["niveau_desaccord"] == "faible"
    assert all(d["propriete"] != "ph" for d in r["divergences"])


def test_ph_ecart_modere_trace_sans_recommandation():
    r = fusionner_diagnostics({"soilgrids": _soilgrids(**SG_SABLEUX, ph=6.0), "capteur": _capteur(ph=6.7)})
    div = next(d for d in r["divergences"] if d["propriete"] == "ph")
    assert div["niveau_desaccord"] == "modere" and div["recommandation"] is None


def test_ph_ecart_fort_recommandation():
    r = fusionner_diagnostics({"soilgrids": _soilgrids(**SG_SABLEUX, ph=5.5), "capteur": _capteur(ph=7.0)})
    div = next(d for d in r["divergences"] if d["propriete"] == "ph")
    assert div["niveau_desaccord"] == "fort" and "étalonner" in div["recommandation"]
    assert r["ph"]["ph_final"] == 5.5


def test_ph_capteur_seulement_si_soilgrids_absent():
    r = fusionner_diagnostics({"capteur": _capteur(ph=6.8)})
    assert r["ph"]["ph_final"] == 6.8 and r["ph"]["source"] == "capteur"


# ---- Traçabilité ITK : règle et niveau de désaccord ----

def test_tracabilite_itk_contient_l_arbitrage(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app
    from app.routers import itk

    async def faux_irrigation(*args, **kwargs):
        raise itk.OpenMeteoError("hors ligne (test)")

    monkeypatch.setattr(itk, "calculer_besoin_irrigation", faux_irrigation)
    fusion = fusionner_diagnostics({
        "pedologique": _pedologique("argileux"), "drone_ia": _drone_ia("sableux"),
        "soilgrids": _soilgrids(**SG_ARGILEUX, ph=5.5), "capteur": _capteur(ph=7.0),
    })
    corps = {"lat": 14.15, "lon": -16.07, "surface_m2": 500, "saison": "hivernage",
             "texture_finale": fusion["texture_finale"], "ph": fusion["ph"]["ph_final"],
             "niveau_confiance_diagnostic": fusion["niveau_confiance_final"], "fusion_diagnostic": fusion}
    d = TestClient(app).post("/api/itk", json=corps).json()
    lignes = {l["champ"]: l for l in d["tracabilite"]}
    assert "désaccord fort" in lignes["diagnostic.texture_finale"]["regle_appliquee"]
    assert lignes["diagnostic.ph"]["source"] == "SoilGrids"
    assert "désaccord fort" in lignes["diagnostic.ph"]["regle_appliquee"]
