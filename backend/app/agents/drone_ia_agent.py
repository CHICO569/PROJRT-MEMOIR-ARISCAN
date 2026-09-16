"""Agent Drone/IA — méthodologie AgriScan+, section 5.2.

STUB — à remplacer par le vrai modèle de classification entraîné sur Colab (transfer
learning, section 3.4/3.5 de la méthodologie) une fois le dataset d'images terrain
constitué. Cette version ne traite aucune image réelle : elle simule une
classification plausible parmi les 7 catégories bio-indicatrices retenues (section
4.2.1), pour permettre de développer et tester l'Agent de fusion (priorité la plus
haute de la hiérarchie) avant que le modèle CV n'existe.

Ne pas confondre avec un vrai résultat de terrain : "niveau_confiance" ici est
lui-même simulé, pas calculé à partir de probabilités softmax d'un modèle réel.
"""

import hashlib
import random

# Espèces bio-indicatrices (section 4.2.1) et la classe de texture qu'elles indiquent
# le plus souvent d'après la méthodologie — utilisé uniquement pour que la simulation
# reste agronomiquement plausible (pas une vraie règle de classification).
ESPECES_INDICATRICES: dict[str, dict] = {
    "Guiera senegalensis": {"texture_indiquee": "sableux", "confiance_espece": "eleve"},
    "Piliostigma reticulatum": {"texture_indiquee": "sableux", "confiance_espece": "eleve"},
    "Acacia senegal": {"texture_indiquee": "sablo-limoneux", "confiance_espece": "eleve"},
    "Acacia seyal": {"texture_indiquee": "sablo-limoneux", "confiance_espece": "eleve"},
    "Faidherbia albida": {"texture_indiquee": "limoneux", "confiance_espece": "eleve"},
    "Anogeissus leiocarpus": {"texture_indiquee": "limoneux", "confiance_espece": "moyen"},
    "Balanites aegyptiaca": {"texture_indiquee": None, "confiance_espece": "faible"},  # pas de fonction pédo-indicatrice démontrée (section 4.2.1)
}


def classifier_vegetation_indicatrice(
    image_ref: str | None = None,
    graine_aleatoire: int | None = None,
) -> dict:
    """STUB. `image_ref` n'est pas traité (pas de vrai modèle de vision branché) —
    accepté seulement pour préfigurer la signature réelle attendue (upload d'image ou
    chemin/URL). `graine_aleatoire` permet de rendre la simulation reproductible en
    test (même graine -> même résultat), sans quoi chaque appel serait aléatoire."""

    rng = random.Random(graine_aleatoire if graine_aleatoire is not None else image_ref)
    espece = rng.choice(list(ESPECES_INDICATRICES.keys()))
    info_espece = ESPECES_INDICATRICES[espece]

    # Score de classification simulé (équivalent d'une probabilité softmax d'un vrai
    # modèle) — plausible mais entièrement fictif.
    score_classification = round(rng.uniform(0.55, 0.98), 2)

    if score_classification >= 0.85:
        niveau_confiance = "eleve"
    elif score_classification >= 0.65:
        niveau_confiance = "moyen"
    else:
        niveau_confiance = "faible"

    # Une classification peu fiable ou une espèce sans fonction pédo-indicatrice
    # démontrée (Balanites aegyptiaca) ne doit pas se traduire par une texture
    # affirmée : cohérent avec le principe de ne jamais fabriquer une donnée.
    texture_indiquee = info_espece["texture_indiquee"] if niveau_confiance != "faible" else None

    return {
        "source": "drone_ia",
        "espece_identifiee": espece,
        "score_classification": score_classification,
        "texture": {"classe": texture_indiquee},
        "niveau_confiance": niveau_confiance,
        "avertissement": "STUB — classification simulée, pas un vrai modèle entraîné",
    }
