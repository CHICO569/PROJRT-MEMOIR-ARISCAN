"""Agent Drone/IA — méthodologie AgriScan+, sections 4.2 / 5.2 / 6.2.

Remplace l'ancien stub (simulation aléatoire via random.Random) par un vrai pipeline
en deux usages distincts :

1. `classifier_image_unique()` — un seul point de mesure, pas de zonage. Compatible
   avec l'usage historique (POST /api/diagnostic/fusion, flag simuler_drone_ia) pour
   une petite parcelle. Utilise le vrai service d'inférence (services/
   drone_inference_service.py) : retourne un statut explicite "modele_non_disponible"
   tant qu'aucun modèle n'est configuré, plus jamais une espèce inventée au hasard.

   NOTE IMPORTANTE : ce chemin d'appel (routers/diagnostic.py) n'a jamais transmis de
   vraie image — `simuler_drone_ia` était un booléen de simulation pure, sans
   `image_ref` réellement exploité même dans l'ancien stub. Conséquence de cette
   correction : tant que personne ne branche une vraie image sur ce chemin, l'appel
   renverra désormais systématiquement "modele_non_disponible" au lieu d'une fausse
   donnée — comportement plus honnête, mais un changement de comportement réel par
   rapport à l'ancien stub qui produisait toujours un résultat plausible. Signalé
   explicitement plutôt que corrigé silencieusement (ce chemin d'appel est hors
   périmètre de la TÂCHE 1, qui porte sur le vrai pipeline batch/zonage ci-dessous).

2. `traiter_batch_images()` — le vrai cas d'usage de la méthodologie (section 6.2,
   grande parcelle) : classification d'un lot d'images géolocalisées + clustering
   spatial DBSCAN pour découper la parcelle en N zones homogènes + création des
   `ZoneHomogene` correspondantes en DB. Voir routers/drone.py pour l'endpoint.
"""

from collections import Counter

import numpy as np
from sklearn.cluster import DBSCAN
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ZoneHomogene
from app.services.drone_inference_service import ESPECES_VALIDES, predict_espece

# Espèces bio-indicatrices (section 4.2.1) -> classe de texture qu'elles indiquent le
# plus souvent d'après la méthodologie. Balanites_aegyptiaca -> None : aucune fonction
# pédo-indicatrice démontrée (section 4.2.1), ne doit jamais indiquer une texture.
TABLE_ESPECE_TEXTURE: dict[str, str | None] = {
    "Guiera_senegalensis": "sableux",
    "Piliostigma_reticulatum": "sablo-limoneux",
    "Acacia_senegal": "sableux_sale",
    "Acacia_seyal": "sableux_sale",
    "Faidherbia_albida": "limoneux_fertile",
    "Anogeissus_leiocarpus": "limoneux",
    "Balanites_aegyptiaca": None,
    "Acacia_tortilis": None,
}

# DBSCAN sur lat/lon en degrés décimaux (pas une vraie projection métrique — approxi-
# mation grossière mais suffisante à l'échelle d'une parcelle agricole, où la
# distorsion latitude/longitude est négligeable sur quelques centaines de mètres).
# 1° de latitude ≈ 111km -> eps=0.0005° ≈ 55m, à calibrer selon la densité réelle
# d'échantillonnage du drone (hauteur de vol, recouvrement des images).
DBSCAN_EPS_DEGRES = 0.0005
# min_samples=1 : un point isolé forme sa propre zone plutôt que d'être classé comme
# bruit (label -1) — cohérent avec le principe de ne jamais perdre silencieusement une
# mesure de terrain déjà réalisée.
DBSCAN_MIN_SAMPLES = 1

SEUIL_CONFIANCE_ELEVE = 0.85
SEUIL_CONFIANCE_MOYEN = 0.65


def _niveau_confiance(score: float) -> str:
    if score >= SEUIL_CONFIANCE_ELEVE:
        return "eleve"
    if score >= SEUIL_CONFIANCE_MOYEN:
        return "moyen"
    return "faible"


def classifier_image_unique(image_bytes: bytes | None) -> dict:
    """Voir docstring module, usage n°1. `image_bytes=None` couvre le cas historique
    où aucune image n'a jamais été transmise (simuler_drone_ia)."""

    if image_bytes is None:
        return {
            "source": "drone_ia",
            "statut": "modele_non_disponible",
            "espece_identifiee": None,
            "texture": {"classe": None},
            "niveau_confiance": "faible",
            "avertissement": "Aucune image fournie — sélection manuelle recommandée.",
        }

    pred = predict_espece(image_bytes)
    if pred["statut"] != "ok":
        return {
            "source": "drone_ia",
            "statut": "modele_non_disponible",
            "espece_identifiee": None,
            "texture": {"classe": None},
            "niveau_confiance": "faible",
            "avertissement": "Modèle de classification non disponible — sélection manuelle recommandée.",
        }

    espece = pred["espece"]
    score = pred["confiance"]
    niveau_confiance = _niveau_confiance(score)
    # Une classification peu fiable ou une espèce sans fonction pédo-indicatrice
    # démontrée ne doit pas se traduire par une texture affirmée.
    texture_indiquee = TABLE_ESPECE_TEXTURE.get(espece) if niveau_confiance != "faible" else None

    return {
        "source": "drone_ia",
        "statut": "ok",
        "espece_identifiee": espece,
        "score_classification": score,
        "alternatives": pred.get("top3", []),
        "texture": {"classe": texture_indiquee},
        "niveau_confiance": niveau_confiance,
    }


def agreger_especes_observees(observations: list[dict]) -> dict | None:
    """Agrège les espèces repérées sur plusieurs photos (une entrée {"espece",
    "confiance"} par photo) en UN résultat Drone/IA au même format que
    classifier_image_unique : l'espèce dominante (somme des confiances), sa confiance
    moyenne et la texture qu'elle indique — jamais de texture si la confiance est
    faible ou si l'espèce n'en indique pas. Retourne None si aucune photo exploitable."""

    # Les photos où le modèle hésite (confiance "faible") ne comptent pas : elles
    # diluaient l'espèce dominante avec du bruit. Si aucune photo n'est assez sûre, la
    # source Drone/IA est simplement absente de la fusion (pas une texture inventée).
    valides = [
        o for o in observations
        if o.get("espece") in ESPECES_VALIDES and _niveau_confiance(o["confiance"]) != "faible"
    ]
    if not valides:
        return None

    poids: dict[str, float] = {}
    for o in valides:
        poids[o["espece"]] = poids.get(o["espece"], 0.0) + o["confiance"]
    espece = max(poids, key=poids.get)
    confiances = [o["confiance"] for o in valides if o["espece"] == espece]
    score = sum(confiances) / len(confiances)
    niveau = _niveau_confiance(score)

    return {
        "source": "drone_ia",
        "statut": "ok",
        "espece_identifiee": espece,
        "score_classification": round(score, 4),
        "nb_photos": len(valides),
        "texture": {"classe": TABLE_ESPECE_TEXTURE.get(espece) if niveau != "faible" else None},
        "niveau_confiance": niveau,
    }


def _clusteriser_par_position(predictions: list[dict]) -> list[dict]:
    """predictions : [{"lat", "lon", "espece", "confiance"}, ...] déjà classifiées
    (par le modèle ou manuellement). Retourne un cluster par zone homogène détectée,
    avec centroïde (point de mesure représentatif, section 6.2) et espèce dominante
    (majorité, pas moyenne des confiances — une majorité simple est plus robuste
    qu'une pondération par confiance quand les scores manuels valent 1.0 par
    convention et écraseraient les scores réels du modèle)."""

    coords = np.array([[p["lat"], p["lon"]] for p in predictions])
    labels = DBSCAN(eps=DBSCAN_EPS_DEGRES, min_samples=DBSCAN_MIN_SAMPLES).fit_predict(coords)

    clusters = []
    for label in sorted(set(labels)):
        membres = [p for p, l in zip(predictions, labels) if l == label]
        especes = Counter(m["espece"] for m in membres)
        espece_dominante, _ = especes.most_common(1)[0]
        clusters.append({
            "espece_dominante": espece_dominante,
            "centroide_lat": sum(m["lat"] for m in membres) / len(membres),
            "centroide_lon": sum(m["lon"] for m in membres) / len(membres),
            "nb_points": len(membres),
            "especes_observees": dict(especes),
        })
    return clusters


async def traiter_batch_images(
    db: AsyncSession,
    parcelle_id,
    images_avec_coords: list[dict],
) -> dict:
    """images_avec_coords : [{"image_bytes": bytes|None, "lat": float, "lon": float,
    "espece_manuelle": str|None}, ...]. Pour chaque image : utilise l'espèce manuelle
    si fournie (mode dégradé, sélection utilisateur — voir routers/drone.py), sinon
    appelle le modèle. Une image sans classification exploitable (ni manuelle, ni
    modèle disponible) est exclue du clustering plutôt que de fausser un cluster avec
    une valeur inventée.

    Crée une ZoneHomogene par cluster détecté (section 6.2) et retourne un résumé."""

    predictions: list[dict] = []
    images_ignorees = 0

    for item in images_avec_coords:
        if item.get("espece_manuelle"):
            predictions.append({
                "lat": item["lat"], "lon": item["lon"],
                "espece": item["espece_manuelle"], "confiance": None,
            })
            continue

        pred = predict_espece(item["image_bytes"]) if item.get("image_bytes") else {"statut": "modele_non_disponible"}
        if pred["statut"] != "ok":
            images_ignorees += 1
            continue
        predictions.append({
            "lat": item["lat"], "lon": item["lon"],
            "espece": pred["espece"], "confiance": pred["confiance"],
        })

    if not predictions:
        return {"zones_creees": 0, "images_ignorees": images_ignorees, "raison": "aucune classification exploitable"}

    clusters = _clusteriser_par_position(predictions)

    zones_resultat = []
    for i, cluster in enumerate(clusters, start=1):
        zone = ZoneHomogene(
            parcelle_id=parcelle_id,
            numero_zone=i,
            point_mesure_lat=cluster["centroide_lat"],
            point_mesure_lon=cluster["centroide_lon"],
            classe_vegetation=cluster["espece_dominante"],
        )
        db.add(zone)
        await db.flush()  # pour récupérer zone.id avant le commit global
        zones_resultat.append({
            "zone_id": str(zone.id),
            "numero_zone": i,
            "espece_dominante": cluster["espece_dominante"],
            "texture_indiquee": TABLE_ESPECE_TEXTURE.get(cluster["espece_dominante"]),
            "nb_points": cluster["nb_points"],
            "point_mesure_lat": cluster["centroide_lat"],
            "point_mesure_lon": cluster["centroide_lon"],
        })

    await db.commit()

    return {"zones_creees": len(zones_resultat), "images_ignorees": images_ignorees, "zones": zones_resultat}
