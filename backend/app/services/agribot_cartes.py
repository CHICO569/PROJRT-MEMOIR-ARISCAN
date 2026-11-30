"""Cartes de variétés pour l'affichage d'AgriBot (2026-10-08).

Les valeurs affichées (cycle, rendement, zones) viennent des fiches du catalogue ISRA
récupérées par le RAG — pas du texte généré par le modèle : une carte ne peut donc pas
contenir de chiffre inventé. Seules les variétés réellement citées dans la réponse sont
affichées. L'en-tête structuré de chaque fiche est produit par
scripts/nettoyer_catalogue_varietal.py."""

import re

DOCUMENT_CATALOGUE = "Catalogue_varietal_Senegal.pdf"
PREFIXE_ENTETE = "Catalogue variétal du Sénégal | "
MOT_VARIETE = re.compile(r"vari[ée]t", re.IGNORECASE)
DEBUT_ZONE = re.compile(r"^(Sud|Nord|Centre|Est|Ouest|Zone|R[ée]gions?)\b", re.IGNORECASE)

INTRO_CARTES = "Voici les variétés du catalogue ISRA citées pour votre question :"
CLOTURE_CARTES = "Pour un choix précis, consultez un agent agricole ou l'ISRA."


def question_sur_varietes(question: str) -> bool:
    return bool(MOT_VARIETE.search(question))


def _compact(texte: str) -> str:
    return re.sub(r"\s+", "", texte).lower()


def _lire_entete(contenu: str) -> dict[str, str]:
    premiere_ligne = contenu.splitlines()[0] if contenu else ""
    if not premiere_ligne.startswith(PREFIXE_ENTETE):
        return {}
    champs = {}
    for morceau in premiere_ligne[len(PREFIXE_ENTETE):].split(" | "):
        cle, _, valeur = morceau.partition(" : ")
        if valeur.strip():
            champs[cle.strip()] = valeur.strip()
    return champs


def extraire_cartes_varietes(references: list[dict], reponse: str) -> list[dict]:
    reponse_compacte = _compact(reponse)
    cartes: list[dict] = []
    deja_vus: set[str] = set()
    for r in references:
        if r["document_source"] != DOCUMENT_CATALOGUE:
            continue
        champs = _lire_entete(r["contenu"])
        nom = champs.get("Variété")
        if not nom or len(nom) > 20 or _compact(nom) in deja_vus or _compact(nom) not in reponse_compacte:
            continue
        deja_vus.add(_compact(nom))
        carte = {"nom": nom}
        if champs.get("Cycle"):
            carte["cycle"] = champs["Cycle"]
        if champs.get("Potentiel de production"):
            carte["rendement"] = re.sub(r"(\d)\.(\d{3})", "\\1\u202f\\2", champs["Potentiel de production"])
        zones = champs.get("Zones/adaptation")
        if zones and DEBUT_ZONE.match(zones):
            carte["zones"] = zones.rstrip(".")
        cartes.append(carte)
    return cartes
