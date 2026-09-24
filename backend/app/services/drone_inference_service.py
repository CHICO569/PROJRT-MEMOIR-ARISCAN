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

import logging
from functools import lru_cache
from io import BytesIO

from app.config import settings

logger = logging.getLogger(__name__)

# Les 7 espèces bio-indicatrices retenues (méthodologie section 4.2.1). Pas de 8e
# classe "dégradée" ici : la "végétation ligneuse clairsemée/dégradée" de la section
# 4.2.1 est un indicateur négatif documentaire, jamais utilisée comme choix manuel
# actif dans l'UI de sélection (voir routers/drone.py) — à ajouter si besoin confirmé.
ESPECES_VALIDES = [
    "Guiera_senegalensis",
    "Piliostigma_reticulatum",
    "Acacia_senegal",
    "Acacia_seyal",
    "Faidherbia_albida",
    "Anogeissus_leiocarpus",
    "Balanites_aegyptiaca",
]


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

    if not settings.hf_model_id:
        return {"statut": "modele_non_disponible"}

    try:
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
        logger.error("Échec de l'inférence Drone/IA (HF_MODEL_ID=%s) : %s", settings.hf_model_id, exc)
        return {"statut": "modele_non_disponible"}
