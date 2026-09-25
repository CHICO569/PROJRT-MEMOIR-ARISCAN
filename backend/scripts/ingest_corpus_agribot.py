"""Ingestion du corpus AgriBot fourni par l'utilisateur (4e revue, étape 3) —
backend/data/AgriBot_Corpus, catalogué dans catalogue_corpus.csv
(dossier;fichier;organisme;zone;theme;niveau_rag;url). Niveau [SCIENTIFIQUE]
uniquement (colonne niveau_rag du catalogue, toutes les lignes valent
"scientifique" à ce jour — pas de logique de niveau alternatif ici).

Prérequis : scripts/_extraire_texte_pdfs.py (Python système, pypdf) doit avoir
tourné avant celui-ci — il produit un .txt nettoyé à côté de chaque .pdf. Ce
script-ci ne lit que ces .txt (jamais les PDF directement) et tourne dans le
venv backend (a besoin de generer_embedding, appel Mistral async).

Usage : python -m scripts.ingest_corpus_agribot
"""

import asyncio
import csv
import re
from pathlib import Path

from sqlalchemy import select

from app.database import obtenir_session
from app.models import ReferenceInstitutionnelle
from app.services.embeddings import generer_embedding

CORPUS_DIR = Path(__file__).resolve().parent.parent / "data" / "AgriBot_Corpus"
CATALOGUE = CORPUS_DIR / "catalogue_corpus.csv"

TAILLE_CHUNK_CARACTERES = 1500
CHEVAUCHEMENT_CARACTERES = 200


def _decouper_bloc_brut(texte: str) -> list[str]:
    """Filet de sécurité (bug réel trouvé en ingérant : CIRAD_Guide_pratique_
    maraichage_Senegal.pdf s'est extrait en UN SEUL bloc de 298756 caractères, sans
    saut de ligne exploitable sur tout le document — pypdf ne préserve pas toujours
    les paragraphes selon la mise en page du PDF source). Un chunk de cette taille
    dépasse la limite de l'API Mistral Embeddings (400 Bad Request) : re-découpage en
    fenêtres fixes avec chevauchement, seulement quand le découpage par paragraphe
    n'a produit aucun repère utilisable."""

    morceaux = []
    debut = 0
    while debut < len(texte):
        fin = debut + TAILLE_CHUNK_CARACTERES
        morceaux.append(texte[debut:fin].strip())
        debut = fin - CHEVAUCHEMENT_CARACTERES
    return [m for m in morceaux if m]


def decouper_en_chunks(texte: str) -> list[str]:
    """Identique à ingest_references.py::decouper_en_chunks (paragraphes, léger
    chevauchement) — dupliqué plutôt qu'importé pour ne pas coupler ce script
    ponctuel au CLI argparse de l'autre."""

    paragraphes = [p.strip() for p in re.split(r"\n\s*\n", texte) if p.strip()]
    paragraphes = [
        sous_bloc
        for p in paragraphes
        for sous_bloc in (_decouper_bloc_brut(p) if len(p) > TAILLE_CHUNK_CARACTERES * 2 else [p])
    ]
    chunks: list[str] = []
    chunk_courant = ""
    for paragraphe in paragraphes:
        if chunk_courant and len(chunk_courant) + len(paragraphe) > TAILLE_CHUNK_CARACTERES:
            chunks.append(chunk_courant)
            chunk_courant = chunk_courant[-CHEVAUCHEMENT_CARACTERES:] + "\n\n" + paragraphe
        else:
            chunk_courant = f"{chunk_courant}\n\n{paragraphe}" if chunk_courant else paragraphe
    if chunk_courant:
        chunks.append(chunk_courant)
    return chunks


async def _deja_ingere(document_source: str) -> bool:
    """Reprise (coupure de courant réelle pendant l'ingestion, 2026-09-25) : si des
    fragments existent déjà pour ce document, on ne le re-traite pas — évite les
    doublons ET de re-payer les appels Mistral Embeddings déjà faits."""

    async with obtenir_session() as db:
        resultat = await db.execute(
            select(ReferenceInstitutionnelle.id).where(ReferenceInstitutionnelle.document_source == document_source).limit(1)
        )
        return resultat.first() is not None


async def ingerer_document(row: dict) -> int | None:
    """Retourne le nombre de fragments ingérés, ou None si le .txt n'existe pas
    (PDF jamais téléchargé, ou scanné — déjà signalé par l'étape d'extraction), ou si
    déjà entièrement ingéré (reprise après interruption)."""

    txt_path = CORPUS_DIR / row["dossier"] / Path(row["fichier"]).with_suffix(".txt").name
    if not txt_path.exists():
        return None

    texte = txt_path.read_text(encoding="utf-8")
    chunks = decouper_en_chunks(texte)
    if not chunks:
        return None

    async with obtenir_session() as db:
        for i, chunk in enumerate(chunks):
            embedding = await generer_embedding(chunk, task_type="RETRIEVAL_DOCUMENT")
            db.add(ReferenceInstitutionnelle(
                document_source=row["fichier"],
                document_titre=row["theme"],
                document_url=row["url"] or None,
                organisme=row["organisme"] or None,
                zone=row["zone"] or None,
                chunk_index=i,
                contenu=chunk,
                embedding=embedding,
            ))
        await db.commit()

    return len(chunks)


async def main() -> None:
    with CATALOGUE.open(encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f, delimiter=";"))

    total_fragments = 0
    total_documents = 0
    ignores: list[str] = []
    deja_ingeres = 0

    for row in rows:
        if await _deja_ingere(row["fichier"]):
            print(f"{row['fichier']} : déjà ingéré, ignoré (reprise).", flush=True)
            deja_ingeres += 1
            continue
        try:
            n = await ingerer_document(row)
        except Exception as exc:  # un document en échec ne doit pas arrêter tout le lot
            print(f"ÉCHEC ingestion {row['fichier']} : {exc}")
            ignores.append(row["fichier"])
            continue
        if n is None:
            ignores.append(row["fichier"])
            continue
        total_fragments += n
        total_documents += 1
        print(f"{row['fichier']} ({row['organisme']}, {row['zone']}) : {n} fragment(s) indexé(s).", flush=True)

    print(f"\nTerminé : {total_fragments} fragment(s) sur {total_documents} document(s) (+{deja_ingeres} déjà ingérés avant, ignorés).")
    if ignores:
        print(f"\n{len(ignores)} document(s) catalogués mais ignorés (PDF absent ou scanné) :")
        for nom in ignores:
            print(f"  - {nom}")


if __name__ == "__main__":
    asyncio.run(main())
