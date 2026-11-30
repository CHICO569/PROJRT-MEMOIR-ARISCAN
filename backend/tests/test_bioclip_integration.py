"""Intégration du modèle BioCLIP (modeles_ia/bioclip) — tests sans torch ni téléchargement :
la tête de classification, le format de réponse et les replis honnêtes."""

import json

import joblib
import numpy as np

from app.agents import drone_ia_agent
from app.agents.drone_ia_agent import TABLE_ESPECE_TEXTURE, classifier_image_unique
from app.services import drone_inference_service as svc


def test_resultat_depuis_probabilites_top3_ordonne():
    classes = ["a", "b", "c", "d"]
    r = svc.resultat_depuis_probabilites([0.1, 0.5, 0.3, 0.1], classes)
    assert r["statut"] == "ok" and r["espece"] == "b" and r["confiance"] == 0.5
    assert [x["espece"] for x in r["top3"]] == ["b", "c", "a"]


def test_tete_bioclip_charge_et_predit_une_classe_valide():
    assert svc.bioclip_present()
    classes = json.loads((svc.DOSSIER_BIOCLIP / "classes.json").read_text(encoding="utf-8"))
    tete = joblib.load(svc.DOSSIER_BIOCLIP / "bioclip_classifier.joblib")
    x = np.random.default_rng(0).normal(size=(1, 512))
    x /= np.linalg.norm(x)
    r = svc.resultat_depuis_probabilites(tete.predict_proba(x)[0], classes)
    assert r["espece"] in svc.ESPECES_VALIDES
    assert abs(sum(c["confiance"] for c in r["top3"]) - 1.0) <= 1.0


def test_toutes_les_classes_du_modele_sont_connues_du_backend():
    classes = json.loads((svc.DOSSIER_BIOCLIP / "classes.json").read_text(encoding="utf-8"))
    assert set(classes) == set(svc.ESPECES_VALIDES)
    assert set(classes) <= set(TABLE_ESPECE_TEXTURE)


def test_acacia_tortilis_n_indique_aucune_texture():
    assert TABLE_ESPECE_TEXTURE["Acacia_tortilis"] is None


def test_modele_en_panne_donne_modele_non_disponible_jamais_une_espece_inventee(monkeypatch):
    def boom(_):
        raise ImportError("torch absent")

    monkeypatch.setattr(svc, "_predire_bioclip", boom)
    assert svc.predict_espece(b"pas une image") == {"statut": "modele_non_disponible"}
    r = classifier_image_unique(b"pas une image")
    assert r["statut"] == "modele_non_disponible" and r["espece_identifiee"] is None


def test_classifier_image_unique_expose_les_alternatives(monkeypatch):
    monkeypatch.setattr(
        drone_ia_agent, "predict_espece",
        lambda _: svc.resultat_depuis_probabilites([0.9, 0.06, 0.04], ["Guiera_senegalensis", "Acacia_seyal", "Acacia_senegal"]),
    )
    r = classifier_image_unique(b"x")
    assert r["espece_identifiee"] == "Guiera_senegalensis"
    assert r["niveau_confiance"] == "eleve" and r["texture"]["classe"] == "sableux"
    assert len(r["alternatives"]) == 3


def test_endpoint_espece_rejette_un_fichier_non_image_et_enrichit_les_alternatives(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app
    from app.routers import ia

    monkeypatch.setattr(
        ia, "classifier_image_unique",
        lambda _: {
            "statut": "ok", "espece_identifiee": "Guiera_senegalensis", "niveau_confiance": "eleve",
            "alternatives": svc.resultat_depuis_probabilites(
                [0.8, 0.15, 0.05], ["Guiera_senegalensis", "Balanites_aegyptiaca", "Acacia_senegal"]
            )["top3"],
        },
    )
    client = TestClient(app)
    assert client.post("/api/ia/espece", files={"image": ("x.txt", b"abc", "text/plain")}).status_code == 422
    r = client.post("/api/ia/espece", files={"image": ("a.jpg", b"\xff\xd8", "image/jpeg")})
    assert r.status_code == 200
    d = r.json()
    assert d["alternatives"][0] == {"espece": "Guiera_senegalensis", "confiance": 0.8, "texture_indiquee": "sableux"}
    assert d["alternatives"][1]["texture_indiquee"] is None
    assert len(d["especes_disponibles"]) == 8


# ---- Parcours "grande surface" : photos IA + fusion sans test pédologique ----

def test_agreger_especes_observees_prend_l_espece_dominante():
    obs = [
        {"espece": "Guiera_senegalensis", "confiance": 0.9},
        {"espece": "Guiera_senegalensis", "confiance": 0.8},
        {"espece": "Acacia_seyal", "confiance": 0.7},
    ]
    r = drone_ia_agent.agreger_especes_observees(obs)
    assert r["espece_identifiee"] == "Guiera_senegalensis" and r["nb_photos"] == 3
    assert r["niveau_confiance"] == "eleve" and r["texture"]["classe"] == "sableux"


def test_agreger_ignore_les_photos_incertaines():
    # confiance faible (< 0.65) : source absente plutôt qu'une texture hasardeuse
    assert drone_ia_agent.agreger_especes_observees([{"espece": "Guiera_senegalensis", "confiance": 0.3}]) is None
    assert drone_ia_agent.agreger_especes_observees([]) is None
    r = drone_ia_agent.agreger_especes_observees([
        {"espece": "Guiera_senegalensis", "confiance": 0.3},
        {"espece": "Faidherbia_albida", "confiance": 0.8},
    ])
    assert r["espece_identifiee"] == "Faidherbia_albida" and r["nb_photos"] == 1


def test_fusion_texture_qualifiee_de_l_ia_converge_avec_soilgrids():
    from app.agents.fusion_agent import fusionner_diagnostics

    r = fusionner_diagnostics({
        "drone_ia": {"texture": {"classe": "sableux_sale"}, "niveau_confiance": "eleve"},
        "soilgrids": {"texture": {"argile_pct": 8, "sable_pct": 80, "limon_pct": 12}, "niveau_confiance": "moyen"},
    })
    assert r["texture_finale"] == "sableux" and r["divergences"] == []


def test_endpoint_fusion_sans_test_pedologique_avec_photos(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app
    from app.routers import diagnostic

    async def faux_soilgrids(lat, lon):
        return {"texture": {"argile_pct": 8, "sable_pct": 80, "limon_pct": 12}, "ph": 6.1, "niveau_confiance": "moyen"}

    monkeypatch.setattr(diagnostic, "query_soilgrids", faux_soilgrids)
    client = TestClient(app)
    corps = {"lat": 14.15, "lon": -16.07, "especes_observees": [{"espece": "Guiera_senegalensis", "confiance": 0.9}]}
    r = client.post("/api/diagnostic/fusion", json=corps)
    assert r.status_code == 200
    d = r.json()
    assert d["pedologique"] is None and d["drone_ia"]["espece_identifiee"] == "Guiera_senegalensis"
    assert d["fusion"]["texture_finale"] == "sableux"
    assert set(d["fusion"]["sources_utilisees"]) == {"drone_ia", "soilgrids"}

    corps["especes_observees"][0]["espece"] = "Baobab_inventé"
    assert client.post("/api/diagnostic/fusion", json=corps).status_code == 422


# ---- Étape 1 de l'analyse : position + SoilGrids, enregistrement seulement avec un compte ----

def test_initialiser_analyse_sans_compte_ne_stocke_rien(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app
    from app.routers import analyse

    async def faux_soilgrids(lat, lon):
        return {"texture": {"argile_pct": 8, "sable_pct": 80, "limon_pct": 12}, "ph": 6.1, "niveau_confiance": "moyen"}

    monkeypatch.setattr(analyse, "query_soilgrids", faux_soilgrids)
    r = TestClient(app).post("/api/analyse/initialiser", json={"lat": 14.15, "lon": -16.07})
    d = r.json()
    assert r.status_code == 200 and d["enregistre"] is False
    assert d["soilgrids"]["texture"]["sable_pct"] == 80 and d["zone_id"] is None


def test_initialiser_analyse_soilgrids_indisponible_reste_utilisable(monkeypatch):
    from fastapi.testclient import TestClient

    from app.agents.soilgrids_agent import SoilGridsError
    from app.main import app
    from app.routers import analyse

    async def en_panne(lat, lon):
        raise SoilGridsError("")

    monkeypatch.setattr(analyse, "query_soilgrids", en_panne)
    d = TestClient(app).post("/api/analyse/initialiser", json={"lat": 14.15, "lon": -16.07}).json()
    assert d["soilgrids"] is None and "soilgrids" in d["erreurs"] and d["erreurs"]["soilgrids"]
