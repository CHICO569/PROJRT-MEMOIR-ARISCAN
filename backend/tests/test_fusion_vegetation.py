"""Étape 1 : la végétation indicatrice (photos classées puis confirmées) arrive bien dans
la fusion, depuis le parcours grande surface (sans test pédologique) et petite surface
(avec test pédologique + capteur), y compris quand l'utilisateur corrige l'IA."""

import pytest
from fastapi.testclient import TestClient

from app.agents import drone_ia_agent
from app.main import app
from app.routers import diagnostic

SOILGRIDS_SABLEUX = {"texture": {"argile_pct": 8, "sable_pct": 80, "limon_pct": 12}, "ph": 6.1, "niveau_confiance": "moyen"}


@pytest.fixture
def client(monkeypatch):
    async def faux_soilgrids(lat, lon):
        return SOILGRIDS_SABLEUX

    monkeypatch.setattr(diagnostic, "query_soilgrids", faux_soilgrids)
    return TestClient(app)


def test_espece_corrigee_compte_a_065_quelle_que_soit_la_valeur_envoyee():
    r = drone_ia_agent.agreger_especes_observees([
        {"espece": "Faidherbia_albida", "confiance": 0.05, "source": "corrigee"},
    ])
    assert r["espece_identifiee"] == "Faidherbia_albida"
    assert r["score_classification"] == drone_ia_agent.CONFIANCE_ESPECE_CORRIGEE == 0.65
    assert r["niveau_confiance"] == "moyen" and r["confirmee_par_utilisateur"] is True
    assert r["photos"] == [{"espece": "Faidherbia_albida", "source": "corrigee", "confiance": 0.65}]


def test_espece_ia_garde_la_probabilite_du_modele():
    r = drone_ia_agent.agreger_especes_observees([{"espece": "Guiera_senegalensis", "confiance": 0.92, "source": "ia"}])
    assert r["score_classification"] == 0.92 and r["niveau_confiance"] == "eleve"
    assert r["confirmee_par_utilisateur"] is False


def test_grande_surface_sans_test_pedologique_drone_ia_dans_la_fusion(client):
    corps = {
        "lat": 14.15, "lon": -16.07,
        "mesures_capteur": {"ph": 6.4, "humidite_pct": 20},
        "especes_observees": [
            {"espece": "Guiera_senegalensis", "confiance": 0.91, "source": "ia"},
            {"espece": "Guiera_senegalensis", "confiance": 0.40, "source": "corrigee"},
        ],
    }
    d = client.post("/api/diagnostic/fusion", json=corps).json()
    assert d["pedologique"] is None
    assert d["drone_ia"]["nb_photos"] == 2 and d["drone_ia"]["confirmee_par_utilisateur"] is True
    assert set(d["fusion"]["sources_utilisees"]) == {"drone_ia", "soilgrids", "capteur"}
    assert d["fusion"]["texture_finale"] == "sableux"


def test_petite_surface_quatre_sources_dans_la_fusion(client):
    corps = {
        "lat": 14.15, "lon": -16.07,
        "test_pedologique": {"texture_manuelle": "sableux"},
        "mesures_capteur": {"ph": 6.4},
        "especes_observees": [{"espece": "Acacia_seyal", "confiance": 0.88, "source": "ia"}],
    }
    d = client.post("/api/diagnostic/fusion", json=corps).json()
    assert d["drone_ia"]["espece_identifiee"] == "Acacia_seyal"
    assert set(d["fusion"]["sources_utilisees"]) == {"drone_ia", "pedologique", "soilgrids", "capteur"}


def test_petite_surface_sans_photo_fonctionne_comme_avant(client):
    corps = {"lat": 14.15, "lon": -16.07, "test_pedologique": {"texture_manuelle": "sableux"}}
    r = client.post("/api/diagnostic/fusion", json=corps)
    assert r.status_code == 200
    d = r.json()
    assert d["drone_ia"] is None
    assert set(d["fusion"]["sources_utilisees"]) == {"pedologique", "soilgrids"}


def test_anciens_drapeaux_de_simulation_ignores(client):
    corps = {"lat": 14.15, "lon": -16.07, "simuler_drone_ia": True, "drone_ia_graine": 3}
    d = client.post("/api/diagnostic/fusion", json=corps).json()
    assert d["drone_ia"] is None


def test_source_inconnue_refusee(client):
    corps = {"lat": 14.15, "lon": -16.07,
             "especes_observees": [{"espece": "Guiera_senegalensis", "confiance": 0.9, "source": "devine"}]}
    assert client.post("/api/diagnostic/fusion", json=corps).status_code == 422
