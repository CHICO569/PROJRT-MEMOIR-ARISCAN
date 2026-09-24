"""Garde-fou anti-hallucination sur les chiffres (refonte 2026-09-24) — vérifie que
les nombres présents dans une réponse d'AgriBot existent bien dans le contexte fourni,
sinon la réponse a probablement inventé une valeur.

Volontairement NON bloquant : un faux positif est facile ici (reformatage "1000" vs
"1 000", un nombre de bon sens comme "3 mois" absent du contexte mais pas inventé...).
Une seule tentative de régénération est faite ; si des nombres suspects subsistent
ensuite, la réponse est quand même renvoyée à l'utilisateur plutôt que de le laisser
sans réponse — mieux vaut un risque résiduel signalé (voir agribot.py) qu'un échec dur."""

import re


def extraire_nombres(texte: str) -> set[str]:
    return set(re.findall(r"\d+(?:[.,]\d+)?", texte.replace(" ", "")))


def nettoyer_markdown(texte: str) -> str:
    """Filet de sécurité déterministe : le prompt système interdit le Markdown (voir
    agribot_prompt.py) car l'UI (AIChatPage.tsx) affiche du texte brut, mais
    ministral-8b-latest n'obéit pas de façon fiable (vérifié : **gras** et # présents
    dans plusieurs réponses réelles malgré la consigne). Retire la syntaxe la plus
    visible plutôt que de compter uniquement sur le suivi d'instruction du modèle."""

    texte = re.sub(r"\*\*(.+?)\*\*", r"\1", texte)  # **gras**
    texte = re.sub(r"(?<!\*)\*(?!\*)(.+?)\*(?!\*)", r"\1", texte)  # *italique*
    texte = re.sub(r"^#{1,6}\s*", "", texte, flags=re.MULTILINE)  # # Titres
    texte = re.sub(r"^[-•]\s+", "", texte, flags=re.MULTILINE)  # - puces / • puces
    return texte.strip()


def verifier_chiffres(reponse: str, contexte: str) -> list[str]:
    """Retourne les nombres présents dans `reponse` mais absents de `contexte`."""

    return sorted(extraire_nombres(reponse) - extraire_nombres(contexte))
