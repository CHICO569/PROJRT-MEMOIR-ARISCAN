"""Classification d'intention d'AgriBot (refonte 2026-09-24) — décide quel contexte
récupérer pour une question donnée. Uniquement par mots-clés, déterministe et gratuit
— pas de fallback LLM comme dans certaines architectures RAG, pour ne pas doubler la
latence/le coût d'un appel Mistral sur chaque message juste pour classifier."""

MOTS_HORS_SUJET = {
    "match", "football", "foot", "basket", "politique", "élection", "film",
    "musique", "acteur", "chanteur", "série", "netflix",
}

# "mon sol" retiré (4e revue AgriBot, re-test 2026-09-25) : bug réel trouvé sur
# "Comment rendre mon sol fertile pour l'oignon ?" — une question générique
# (sans user_id ni resume_session) classée à tort "parcelle" juste à cause de
# "mon sol", d'où un "vous n'avez pas de diagnostic" collé devant une réponse
# agronomique générale sans rapport avec un vrai diagnostic de parcelle. Les
# autres formulations ("ma parcelle", "mon diagnostic"...) restent assez
# spécifiques pour ne pas avoir ce problème.
MOTS_PARCELLE = {
    "ma parcelle", "mon champ", "on me conseille", "on me recommande",
    "combien d'eau", "mon diagnostic", "ma culture", "mon itk", "mon analyse",
    "ma terre", "mon terrain",
}

# Corrigé après revue (2026-09-24, 2e passe) : ces mots sont trop génériques pour
# classer "parcelle" par défaut ("semis"/"plants" peuvent porter sur une culture en
# général), mais doivent le devenir dès qu'un diagnostic de parcelle existe déjà
# (session en cours ou compte réel) — l'utilisateur qui vient de voir son diagnostic
# et demande "combien de semences" parle presque toujours DE SA parcelle, pas d'une
# question agronomique générale.
# "texture"/"le ph" ajoutés (4e revue, re-test 2026-09-25) : bug réel trouvé sur
# "Quelle est la texture de mon sol ?" (utilisateur avec un vrai diagnostic en base) —
# retomba en intention "agronomie" (donc RAG générique, ignorant complètement le
# vrai diagnostic) après le retrait de "mon sol" de MOTS_PARCELLE (qui, lui, causait
# un faux positif différent sur "comment rendre mon sol fertile" SANS diagnostic).
# Ici même logique que semis/densité : "texture"/"le ph" seuls sont trop génériques
# hors contexte, mais deviennent fiables dès qu'un vrai diagnostic existe.
MOTS_GENERIQUES_PARCELLE_SI_CONTEXTE = {
    "combien de semences", "semis", "plants", "densité", "densite", "texture", "le ph",
}

MOTS_SAVOIR_LOCAL = {
    "anciens", "tradition", "grand-père", "grand-mère", "ancêtres", "village",
    "savoir local", "pratique locale", "autrefois",
}


def detecter_intention(question: str, a_contexte_parcelle_disponible: bool = False) -> str:
    """Retourne 'parcelle' | 'savoir_local' | 'hors_sujet' | 'agronomie' (défaut).

    `a_contexte_parcelle_disponible` : True si un resume_session ou un user_id a été
    fourni (donc un vrai diagnostic est potentiellement disponible) — élargit la
    détection "parcelle" aux mots génériques de semis/densité (voir
    MOTS_GENERIQUES_PARCELLE_SI_CONTEXTE) qui, seuls, seraient trop ambigus."""

    ql = question.lower()

    if any(mot in ql for mot in MOTS_HORS_SUJET):
        return "hors_sujet"
    if any(mot in ql for mot in MOTS_PARCELLE):
        return "parcelle"
    if a_contexte_parcelle_disponible and any(mot in ql for mot in MOTS_GENERIQUES_PARCELLE_SI_CONTEXTE):
        return "parcelle"
    if any(mot in ql for mot in MOTS_SAVOIR_LOCAL):
        return "savoir_local"
    return "agronomie"
