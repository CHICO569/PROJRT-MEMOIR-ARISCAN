"""Reconstruit le Catalogue_varietal_Senegal dans references_institutionnelles : UN fragment
par fiche variétale (au lieu de fragments qui coupaient une fiche en deux).

Bugs réels trouvés 2026-10-08 : (1) une fiche (nom de variété d'un côté, zones et rendement
de l'autre) était coupée en plusieurs fragments, d'où des réponses AgriBot qui mélangeaient
des variétés ; (2) l'extraction OCR répète chaque nom 4 fois ("73 73 73 73-- --33 33 33 33") ;
(3) « NOM DE LA LIGNEE » (code interne, ex. 1086) était pris pour le nom de la variété.

Source de vérité : backend/data/AgriBot_Corpus/05_References_Senegal/Catalogue_varietal_Senegal.txt.
Chaque fragment commence par une ligne d'en-tête structurée puis le texte de la fiche nettoyé.
Le préambule (page de titre + sommaire) n'est pas réindexé. Idempotent : remplace tous les
fragments existants du document. Usage : python scripts/nettoyer_catalogue_varietal.py [--appliquer]
"""

import asyncio
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import delete, select  # noqa: E402

from app.database import obtenir_session  # noqa: E402
from app.models import ReferenceInstitutionnelle  # noqa: E402
from app.services.embeddings import generer_embedding  # noqa: E402

DOCUMENT = "Catalogue_varietal_Senegal.pdf"
SOURCE_TXT = Path(__file__).resolve().parent.parent / "data" / "AgriBot_Corpus" / "05_References_Senegal" / "Catalogue_varietal_Senegal.txt"
LIBELLE_LIGNEE = "CODE INTERNE DE LIGNEE (n'est PAS le nom de la variété)"
LIMITE_CARACTERES = 12000  # ~ largement sous les 8192 tokens de mistral-embed


def _segment_propre(segment: str) -> str | None:
    """Plus petit groupe de mots qui, répété au moins 2 fois, reconstitue le segment."""
    mots = segment.split()
    for taille in range(1, len(mots) // 2 + 1):
        if len(mots) % taille == 0 and mots == mots[:taille] * (len(mots) // taille):
            return " ".join(mots[:taille])
    return None


def nettoyer_nom_variete(nom_brut: str) -> str | None:
    nom = nom_brut.strip().lstrip(": ").strip()
    segments = [s.strip() for s in re.split(r"\s*-\s*-\s*-\s*-?|\s*--\s*--\s*", nom) if s.strip()]
    propres = [_segment_propre(s) for s in segments]
    if not propres or any(p is None for p in propres):
        return None
    return "-".join(propres)


def _premier(motif: str, texte: str, flags: int = 0) -> str | None:
    m = re.search(motif, texte, flags)
    valeur = m.group(1).strip() if m else ""
    return valeur or None


def decouper_fiches(texte: str) -> list[str]:
    morceaux = re.split(r"(?m)^(?=ESPECE\s*:)", texte)
    return [m.strip() for m in morceaux if m.lstrip().startswith("ESPECE")]


def nettoyer_fiche(fiche: str) -> str:
    def remplacer(m: re.Match) -> str:
        propre = nettoyer_nom_variete(m.group(2))
        return f"{m.group(1)}{propre}" if propre else m.group(0)

    fiche = re.sub(r"(NOM DE LA VARIETE\s*:+\s*)([^\n]*?)(?=\s{3,}|\n|$)", remplacer, fiche)
    fiche = fiche.replace("NOM DE LA LIGNEE", LIBELLE_LIGNEE)
    return re.sub(r"[ \t]{3,}", "  ", fiche)


def construire_entete(fiche_brute: str, fiche_propre: str) -> str:
    espece = _premier(r"ESPECE\s*:\s*(.+?)(?=\s{2,}|\n|$)", fiche_propre)
    nom_ocr = _premier(r"NOM DE LA VARIETE[ \t]*:+[ \t:]*(\S[^\n]*)", fiche_brute) or ""
    nom = nettoyer_nom_variete(nom_ocr) or nom_ocr or None
    lignee = _premier(r"NOM DE LA LIGNEE[ \t]*:[ \t]*(\S[^\n]*)", fiche_brute)
    cycle = _premier(r"Cycle de maturation[ \t]*:[ \t]*(\S[^\n]*)", fiche_propre)
    potentiel = _premier(
        r"(?:Potentiel de production|Potentiel de rendement|Rendement potentiel)[ \t]*:[ \t]*(\S[^\n]*)", fiche_propre
    )
    zones = _premier(r"(?m)^(.*\b(?:régions?|Zones?)\b.*)$", fiche_propre)
    champs = [
        ("Variété", nom), ("Espèce", espece), ("Lignée (code interne, pas le nom)", lignee),
        ("Zones/adaptation", zones), ("Cycle", cycle), ("Potentiel de production", potentiel),
    ]
    return "Catalogue variétal du Sénégal | " + " | ".join(f"{k} : {v}" for k, v in champs if v)


def reconstruire_fragments(texte: str) -> list[str]:
    fragments = []
    for brute in decouper_fiches(texte):
        propre = nettoyer_fiche(brute)
        fragments.append(f"{construire_entete(brute, propre)}\n{propre}")
    return fragments


async def main(appliquer: bool) -> None:
    fragments = reconstruire_fragments(SOURCE_TXT.read_text(encoding="utf-8"))
    plus_long = max(len(f) for f in fragments)
    assert plus_long < LIMITE_CARACTERES, f"fiche trop longue pour l'embedding : {plus_long} caractères"
    print(f"{len(fragments)} fiche(s) reconstruite(s), la plus longue : {plus_long} caractères.")
    if not appliquer:
        for f in fragments:
            if "73-33" in f.splitlines()[0]:
                print("\n--- exemple (73-33) ---\n" + f[:900])
                break
        print("\n(dry-run : rien n'a été écrit)")
        return

    async with obtenir_session() as db:
        modele = (await db.execute(
            select(ReferenceInstitutionnelle).where(ReferenceInstitutionnelle.document_source == DOCUMENT).limit(1)
        )).scalar_one()
        meta = dict(
            document_source=DOCUMENT, document_titre=modele.document_titre, document_url=modele.document_url,
            organisme=modele.organisme, zone=modele.zone,
        )
        # Embeddings d'abord, écriture ensuite : un échec Mistral en cours de route ne laisse
        # jamais le catalogue à moitié remplacé.
        embeddings = [await generer_embedding(f, task_type="RETRIEVAL_DOCUMENT") for f in fragments]
        await db.execute(delete(ReferenceInstitutionnelle).where(ReferenceInstitutionnelle.document_source == DOCUMENT))
        db.add_all(
            ReferenceInstitutionnelle(chunk_index=i, contenu=f, embedding=e, **meta)
            for i, (f, e) in enumerate(zip(fragments, embeddings))
        )
        await db.commit()
    print(f"{len(fragments)} fragment(s) écrit(s) pour {DOCUMENT}.")


if __name__ == "__main__":
    asyncio.run(main("--appliquer" in sys.argv))
