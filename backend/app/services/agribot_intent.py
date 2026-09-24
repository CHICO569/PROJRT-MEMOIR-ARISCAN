"""Classification d'intention d'AgriBot (refonte 2026-09-24) — décide quel contexte
récupérer pour une question donnée. Uniquement par mots-clés, déterministe et gratuit
— pas de fallback LLM comme dans certaines architectures RAG, pour ne pas doubler la
latence/le coût d'un appel Mistral sur chaque message juste pour classifier."""

MOTS_HORS_SUJET = {
    "match", "football", "foot", "basket", "politique", "élection", "film",
    "musique", "acteur", "chanteur", "série", "netflix",
}

MOTS_PARCELLE = {
    "ma parcelle", "mon champ", "mon sol", "on me conseille", "on me recommande",
    "combien d'eau", "mon diagnostic", "ma culture", "mon itk", "mon analyse",
    "ma terre", "mon terrain",
}

# Corrigé après revue (2026-09-24, 2e passe) : ces mots sont trop génériques pour
# classer "parcelle" par défaut ("semis"/"plants" peuvent porter sur une culture en
# général), mais doivent le devenir dès qu'un diagnostic de parcelle existe déjà
# (session en cours ou compte réel) — l'utilisateur qui vient de voir son diagnostic
# et demande "combien de semences" parle presque toujours DE SA parcelle, pas d'une
# question agronomique générale.
MOTS_GENERIQUES_PARCELLE_SI_CONTEXTE = {
    "combien de semences", "semis", "plants", "densité", "densite",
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
