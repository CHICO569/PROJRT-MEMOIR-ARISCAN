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

MOTS_SAVOIR_LOCAL = {
    "anciens", "tradition", "grand-père", "grand-mère", "ancêtres", "village",
    "savoir local", "pratique locale", "autrefois",
}


def detecter_intention(question: str) -> str:
    """Retourne 'parcelle' | 'savoir_local' | 'hors_sujet' | 'agronomie' (défaut)."""

    ql = question.lower()

    if any(mot in ql for mot in MOTS_HORS_SUJET):
        return "hors_sujet"
    if any(mot in ql for mot in MOTS_PARCELLE):
        return "parcelle"
    if any(mot in ql for mot in MOTS_SAVOIR_LOCAL):
        return "savoir_local"
    return "agronomie"
