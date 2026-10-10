"""Garde-fou anti-hallucination sur les chiffres (refonte 2026-09-24) — vérifie que
les nombres présents dans une réponse d'AgriBot existent bien dans le contexte fourni,
sinon la réponse a probablement inventé une valeur.

Volontairement NON bloquant : un faux positif est facile ici (reformatage "1000" vs
"1 000", un nombre de bon sens comme "3 mois" absent du contexte mais pas inventé...).
Une seule tentative de régénération est faite ; si des nombres suspects subsistent
ensuite, la réponse est quand même renvoyée à l'utilisateur plutôt que de le laisser
sans réponse — mieux vaut un risque résiduel signalé (voir agribot.py) qu'un échec dur."""

import re
import unicodedata


def extraire_nombres(texte: str) -> set[str]:
    brut = set(re.findall(r"\d+(?:[.,]\d+)?", texte.replace(" ", "")))
    # Séparateur de milliers : "2.000" (source) et "2 000"/"2000" (réponse) sont le même
    # nombre — sans ça, le garde-fou signalait à tort un chiffre pourtant présent dans
    # le contexte (bug réel 2026-10-08, rendement "2.000 à 2.500 kg/ha").
    milliers = {re.sub(r"[.,]", "", n) for n in brut if re.fullmatch(r"\d{1,3}(?:[.,]\d{3})+", n)}
    return brut | milliers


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


def retirer_phrases_suspectes(reponse: str, contexte: str) -> str:
    """Repli sûr (correction demandée après revue, 2026-09-24) : si un chiffre inventé
    persiste même après la tentative de régénération de agribot.py, on ne renvoie plus
    la réponse telle quelle — on retire précisément les phrases qui contiennent un
    chiffre absent du contexte, plutôt que de risquer de transmettre une donnée
    inventée à un producteur. Une phrase entièrement retirée peut laisser une réponse
    plus courte, voire vide ; l'appelant doit gérer ce dernier cas (voir agribot.py)."""

    nombres_contexte = extraire_nombres(contexte)
    # Découpage simple par phrase : suffisant pour du texte déjà nettoyé du Markdown
    # (nettoyer_markdown tourne après ce garde-fou, mais les phrases restent des
    # phrases avec ou sans Markdown).
    phrases = re.split(r"(?<=[.!?])\s+", reponse)
    phrases_gardees = [
        p for p in phrases if not (extraire_nombres(p) - nombres_contexte)
    ]
    resultat = " ".join(phrases_gardees).strip()
    return resultat or "Je n'ai pas d'information fiable et vérifiable sur ce point précis — rapprochez-vous d'un technicien agricole."


# Bugs critiques trouvés en revue (2026-09-24, 2e passe) — le prompt seul ne suffisait
# pas (déjà observé sur le Markdown et le conseil non sourcé) : deux garde-fous
# déterministes de plus, appliqués côté backend dans agribot.py.

_MOTIF_DOSE = re.compile(r"\d+(?:[.,]\d+)?\s*(?:kg|g|t)\b", re.IGNORECASE)
_MOTS_FERTILISATION = (
    "engrais", "urée", "uree", "dap", "npk", "n-p-k", "azote", "phosphore", "potassium",
    "kcl", "fertilisant", "fumure", "fertilisation",
)


def contient_dose_chiffree(texte: str) -> bool:
    """Détecte une quantité chiffrée avec unité de masse (kg/g/t) PRÈS d'un mot lié à
    la fertilisation — utilisé quand la fertilisation de la parcelle n'est PAS validée
    (agribot_contexte.py) : dans ce cas AUCUNE dose chiffrée ne doit jamais apparaître.
    Bug réel trouvé en test : "150 kg d'urée" donné comme dose de LA parcelle alors que
    le contexte disait explicitement "non validée", avec en plus une conversion unité
    inventée (150 kg d'urée présenté comme "150 kg N", faux — l'urée est ~46% N).

    Nécessite un mot de fertilisation à proximité (même phrase) — sinon un vrai bug
    a été trouvé en testant CETTE correction : la quantité de semences ("39.22 kg de
    semences", une donnée légitime, sans rapport avec la fertilisation) était bloquée
    à tort par un simple motif "nombre + kg" trop large."""

    for phrase in re.split(r"(?<=[.!?])\s+", texte):
        if _MOTIF_DOSE.search(phrase) and any(m in phrase.lower() for m in _MOTS_FERTILISATION):
            return True
    return False


_MOTIF_QUANTITE = re.compile(r"\d+(?:[.,]\d+)?\s*(?:kg|g|t|quintaux?)\b", re.IGNORECASE)
_MOTS_RENDEMENT = ("rendement", "récolte", "recolte", "production attendue", "quintaux", "tonnes à l'hectare", "tonnes a l'hectare")


def contient_rendement_chiffre(texte: str) -> bool:
    """Même principe que contient_dose_chiffree, pour les rendements chiffrés (revue
    2026-09-24, 4e passe) — en mode "conseil général" (aucune source réelle), un
    rendement précis ("5 t/ha") n'est pas plus fiable qu'une dose précise : ça dépend
    de facteurs (variété, saison, pratiques) qu'AgriBot ne connaît pas pour CETTE
    parcelle. Autorisé uniquement si la source vient de [DONNÉES_PARCELLE] ou d'un
    [SCIENTIFIQUE] correctement cité — ce garde-fou ne s'applique qu'en mode conseil
    général (voir agribot.py), pas partout, pour ne pas bloquer une vraie statistique
    DAPSA citée avec sa source."""

    for phrase in re.split(r"(?<=[.!?])\s+", texte):
        if _MOTIF_QUANTITE.search(phrase) and any(m in phrase.lower() for m in _MOTS_RENDEMENT):
            return True
    return False


_MOTS_SAVOIR_LOCAL = (
    "savoir local", "savoir endogène", "savoirs locaux", "savoirs endogènes",
    "pratique locale", "pratiques locales", "producteurs rapportent", "producteurs disent",
    "les anciens", "la tradition", "traditionnellement", "selon les producteurs",
)


_MOTIF_REPETITION = re.compile(r"(\b\w+\b)(?:[\s,]+\1\b){2,}", re.IGNORECASE | re.UNICODE)


def contient_repetition_suspecte(texte: str) -> bool:
    """Détecte une dégénérescence de génération — un même mot répété consécutivement,
    OU une même LONGUE phrase (6 à 8 mots) répétée 3 fois ou plus. Mode d'échec réel
    trouvé en testant en wolof (4e revue AgriBot, 2026-09-25) : ministral-8b-latest part
    en boucle sur cette langue à plus faibles ressources pour lui — parfois un seul mot
    ("yuññu yuññu yuññu..."), parfois une phrase entière (~10-13 mots) répétée presque
    verbatim plusieurs fois.

    Bug réel trouvé en testant le diagnostic de maladies (2026-10-01) : une 1ère version
    comptait des n-grammes de 2 à 4 mots, ce qui faisait un FAUX POSITIF sur une liste de
    diagnostic différentiel parfaitement légitime — "Cela pourrait être le mildiou...
    Cela pourrait être l'oïdium... Cela pourrait être la stemphyliose" répète la
    transition courte "cela pourrait être" 3 fois, avec un contenu différent à chaque
    fois (pas une dégénérescence). Les n-grammes courts font quasi-toujours ça sur une
    énumération structurée. Relevé à 6-8 mots : une vraie dégénérescence répète un bien
    plus long passage quasi mot pour mot, une énumération légitime ne répète jamais une
    séquence aussi longue identique à l'identique."""

    if _MOTIF_REPETITION.search(texte):
        return True

    mots = re.findall(r"\w+", texte.lower())
    for taille_ngramme in (6, 7, 8):
        if len(mots) < taille_ngramme * 3:
            continue
        compteur: dict[tuple[str, ...], int] = {}
        for i in range(len(mots) - taille_ngramme + 1):
            ngramme = tuple(mots[i : i + taille_ngramme])
            compteur[ngramme] = compteur.get(ngramme, 0) + 1
            if compteur[ngramme] >= 3:
                return True
    return False


def contient_attribution_savoir_local(texte: str) -> bool:
    """Détecte une attribution à un "savoir local"/"les anciens"/"la tradition" —
    utilisé quand AUCUNE source [SAVOIR_LOCAL] n'a réellement été récupérée par le RAG
    (savoirs_endogenes est vide aujourd'hui, en attente d'un vrai import). Bug réel
    trouvé en test : AgriBot affirmait "pratiques rapportées par des producteurs" sans
    qu'aucun savoir local n'ait été retrouvé pour la question — entièrement inventé."""

    texte_bas = texte.lower()
    return any(m in texte_bas for m in _MOTS_SAVOIR_LOCAL)


# Bug réel trouvé 2026-10-08 : "semis pluvial entre le 10 et le 30 décembre" pour
# Kaolack. Le chiffre ET le mois étaient bien présents dans le contexte (donc
# verifier_chiffres ne pouvait rien voir) : le fragment venait d'une fiche de Madagascar
# (Menabe, saison des pluies décembre-avril), mal étiquetée "Afrique". Un contrôle "le
# mois existe dans le contexte" n'aurait pas détecté ce cas — d'où ce garde-fou métier
# basé sur le calendrier agricole du bassin arachidier (hivernage mai-août).

_MOIS = (
    "janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout",
    "septembre", "octobre", "novembre", "decembre",
)
_MOIS_SEMIS_PLUVIAL_SENEGAL = {"mai", "juin", "juillet", "aout", "septembre"}
_MOTS_PLUVIAL = ("pluvial", "saison des pluies", "hivernage", "pluies")
_MOTS_AUTRE_CYCLE = ("contre-saison", "contre saison", "decrue", "irrigu", "pepiniere", "repiquage")


def _normaliser(texte: str) -> str:
    return unicodedata.normalize("NFD", texte.lower()).encode("ascii", "ignore").decode()


def _phrase_semis_pluvial_incoherente(phrase: str) -> bool:
    p = _normaliser(phrase)
    if not any(m in p for m in ("semis", "semer", "semez")):
        return False
    if not any(m in p for m in _MOTS_PLUVIAL) or any(m in p for m in _MOTS_AUTRE_CYCLE):
        return False
    cites = {m for m in _MOIS if re.search(rf"\b{m}\b", p)}
    return bool(cites) and not cites & _MOIS_SEMIS_PLUVIAL_SENEGAL


def retirer_semis_pluvial_incoherent(reponse: str) -> tuple[str, bool]:
    """Retire les phrases qui situent un semis pluvial hors de l'hivernage sénégalais
    (mai-août). Retourne (réponse nettoyée, True si au moins une phrase a été retirée).
    Les semis de contre-saison/décrue/irrigués/pépinière sont exclus du contrôle."""

    phrases = re.split(r"(?<=[.!?])\s+", reponse)
    gardees = [p for p in phrases if not _phrase_semis_pluvial_incoherente(p)]
    if len(gardees) == len(phrases):
        return reponse, False
    return " ".join(gardees).strip(), True
