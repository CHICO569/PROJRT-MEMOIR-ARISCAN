"""Service d'inférence pour l'Agent Drone/IA (méthodologie section 4.2/5.2).

Remplace la simulation aléatoire de l'ancien stub (agents/drone_ia_agent.py) : si un
modèle Hugging Face est configuré (HF_MODEL_ID dans .env), charge-le et fait une
vraie inférence. Sinon, retourne un statut explicite "modele_non_disponible" plutôt
que de fabriquer une espèce au hasard qui polluerait le diagnostic — au routeur
(routers/drone.py) de proposer alors une sélection manuelle à l'utilisateur.

Modèle recommandé pour le fine-tuning (voir échange avec l'utilisateur) :
EfficientNet (ex. checkpoint de base "google/efficientnet-b0") plutôt que ViT — avec
~200 images/espèce (~1600 images sur 8 classes), c'est un petit dataset ; les CNN
comme EfficientNet ont des biais inductifs (localité, invariance par translation) qui
généralisent mieux que les Transformers à cette échelle, et restent plus légers à
l'inférence pour un futur déploiement terrain. Le modèle DOIT être exposé via
`AutoModelForImageClassification`/`AutoImageProcessor` (interface générique
transformers) pour que ce service reste inchangé quel que soit le choix final
d'architecture.

Import de torch/transformers/PIL VOLONTAIREMENT DIFFÉRÉ (à l'intérieur des fonctions) :
dépendances lourdes, inutiles tant qu'aucun modèle n'est configuré — le reste de
l'application ne doit pas dépendre de leur installation pour démarrer.
"""

import json
import logging
from functools import lru_cache
from io import BytesIO
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

# Les 7 espèces bio-indicatrices retenues (méthodologie section 4.2.1) + Acacia_tortilis
# (8e classe du modèle BioCLIP entraîné : aucune fonction pédo-indicatrice documentée,
# donc jamais de texture déduite — même traitement que Balanites, voir
# agents/drone_ia_agent.py::TABLE_ESPECE_TEXTURE). Pas de classe "dégradée" ici : la
# "végétation ligneuse clairsemée/dégradée" de la section 4.2.1 est un indicateur négatif
# documentaire, jamais utilisée comme choix manuel actif dans l'UI de sélection (voir
# routers/drone.py) — à ajouter si besoin confirmé.
ESPECES_VALIDES = [
    "Guiera_senegalensis",
    "Piliostigma_reticulatum",
    "Acacia_senegal",
    "Acacia_seyal",
    "Faidherbia_albida",
    "Anogeissus_leiocarpus",
    "Balanites_aegyptiaca",
    "Acacia_tortilis",
]

# Modèle BioCLIP (ViT-B/16 gelé) + régression logistique, entraîné par l'utilisateur
# (855/107/107 images, 8 espèces ; précision test ~90 %, top-3 99 %, voir
# modeles_ia/bioclip/resume.json). Prioritaire sur HF_MODEL_ID dès que la tête
# (bioclip_classifier.joblib) est présente. Les caractéristiques d'entraînement sont
# normalisées L2 (norme 1.0 vérifiée sur features_test.npy) : le même traitement est
# appliqué à l'inférence.
DOSSIER_BIOCLIP = Path(__file__).resolve().parents[2] / "modeles_ia" / "bioclip"
BIOCLIP_OPEN_CLIP_ID = "hf-hub:imageomics/bioclip"


def bioclip_present() -> bool:
    return (DOSSIER_BIOCLIP / "bioclip_classifier.joblib").exists()


def modele_disponible() -> bool:
    """Vrai si un modèle de classification est configuré (BioCLIP local ou HF_MODEL_ID)."""
    return bioclip_present() or bool(settings.hf_model_id)


def resultat_depuis_probabilites(probabilites, classes: list[str]) -> dict:
    """Format de réponse commun à tous les modèles + top-3 (99 % de précision top-3 sur
    le test : l'UI peut proposer 3 espèces à confirmer). Pur calcul, testable sans torch."""
    ordre = sorted(range(len(classes)), key=lambda i: float(probabilites[i]), reverse=True)
    top3 = [{"espece": classes[i], "confiance": round(float(probabilites[i]), 4)} for i in ordre[:3]]
    return {"statut": "ok", "espece": top3[0]["espece"], "confiance": top3[0]["confiance"], "top3": top3}


@lru_cache(maxsize=1)
def _charger_bioclip():
    """Charge BioCLIP + la tête une seule fois (le chargement prend plusieurs secondes)."""
    import joblib
    import open_clip

    modele, _, preprocess = open_clip.create_model_and_transforms(BIOCLIP_OPEN_CLIP_ID)
    modele.eval()
    tete = joblib.load(DOSSIER_BIOCLIP / "bioclip_classifier.joblib")
    classes = json.loads((DOSSIER_BIOCLIP / "classes.json").read_text(encoding="utf-8"))
    return modele, preprocess, tete, classes


def _predire_bioclip(image_bytes: bytes) -> dict:
    import torch
    from PIL import Image

    modele, preprocess, tete, classes = _charger_bioclip()
    image = Image.open(BytesIO(image_bytes)).convert("RGB")
    with torch.no_grad():
        caracteristiques = modele.encode_image(preprocess(image).unsqueeze(0))
        caracteristiques = caracteristiques / caracteristiques.norm(dim=-1, keepdim=True)
    probabilites = tete.predict_proba(caracteristiques.cpu().numpy())[0]
    return resultat_depuis_probabilites(probabilites, classes)


@lru_cache(maxsize=1)
def _charger_modele():
    """Charge le modèle + le processor une seule fois (cache) — le chargement d'un
    modèle Hugging Face prend plusieurs secondes, inacceptable à chaque appel."""
    from transformers import AutoImageProcessor, AutoModelForImageClassification

    processor = AutoImageProcessor.from_pretrained(settings.hf_model_id)
    modele = AutoModelForImageClassification.from_pretrained(settings.hf_model_id)
    modele.eval()
    return processor, modele


def predict_espece(image_bytes: bytes) -> dict:
    """Retourne {"statut": "ok", "espece": str, "confiance": float} si un modèle est
    configuré et l'inférence réussit, ou {"statut": "modele_non_disponible"} sinon —
    JAMAIS une espèce inventée au hasard (voir docstring module)."""

    if not modele_disponible():
        return {"statut": "modele_non_disponible"}

    try:
        if bioclip_present():
            return _predire_bioclip(image_bytes)

        import torch
        from PIL import Image

        processor, modele = _charger_modele()
        image = Image.open(BytesIO(image_bytes)).convert("RGB")
        entrees = processor(images=image, return_tensors="pt")

        with torch.no_grad():
            sorties = modele(**entrees)
            probabilites = torch.nn.functional.softmax(sorties.logits, dim=-1)[0]
            indice_max = int(torch.argmax(probabilites))
            confiance = float(probabilites[indice_max])

        espece = modele.config.id2label.get(indice_max, str(indice_max))
        return {"statut": "ok", "espece": espece, "confiance": round(confiance, 4)}
    except Exception as exc:
        # Un modèle configuré mais défaillant (poids corrompus, mauvais format,
        # image illisible...) ne doit pas non plus fabriquer une fausse espèce — même
        # repli explicite que "pas de modèle du tout", mais on logue l'erreur réelle
        # pour ne pas la masquer complètement en développement.
        logger.error(
            "Échec de l'inférence Drone/IA (%s) : %s",
            "BioCLIP" if bioclip_present() else f"HF_MODEL_ID={settings.hf_model_id}", exc,
        )
        return {"statut": "modele_non_disponible"}
