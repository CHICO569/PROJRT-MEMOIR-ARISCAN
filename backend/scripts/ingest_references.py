"""Ingestion du corpus RAG "références institutionnelles" (FAO/ISRA/DAPSA) —
méthodologie section 9/11, corpus n°2 (voir supabase/migrations/002_rag.sql).

Usage :
    python -m scripts.ingest_references --fichier chemin/vers/doc.txt --organisme FAO --titre "..." --url "..."
    python -m scripts.ingest_references --dossier chemin/vers/dossier/ --organisme ISRA

Attend des fichiers texte (.txt/.md) — si les documents fournis sont des PDF,
extraire le texte d'abord (ex. skill "pdf" côté Claude, ou tout outil équivalent) :
ce script ne fait pas lui-même l'extraction PDF pour rester simple et sans nouvelle
dépendance lourde (pas de PyPDF2/pdfplumber ajouté juste pour ça).

Découpage (chunking) : par paragraphes, regroupés jusqu'à ~TAILLE_CHUNK_CARACTERES
caractères, avec un léger chevauchement — pas un découpage arbitraire par nombre de
caractères qui couperait une phrase en deux (voir doc RAG fournie par l'utilisateur,
section 3.1 : "chunking... léger chevauchement... pour ne pas couper une idée en deux").
"""

import argparse
import asyncio
import re
from pathlib import Path

from app.database import obtenir_session
from app.models import ReferenceInstitutionnelle
from app.services.embeddings import generer_embedding

TAILLE_CHUNK_CARACTERES = 1500
CHEVAUCHEMENT_CARACTERES = 200


def decouper_en_chunks(texte: str) -> list[str]:
    paragraphes = [p.strip() for p in re.split(r"\n\s*\n", texte) if p.strip()]

    chunks: list[str] = []
    chunk_courant = ""
    for paragraphe in paragraphes:
        if chunk_courant and len(chunk_courant) + len(paragraphe) > TAILLE_CHUNK_CARACTERES:
            chunks.append(chunk_courant)
            # Chevauchement : on repart avec la fin du chunk précédent, pour ne pas
            # perdre le contexte à la frontière entre deux chunks.
            chunk_courant = chunk_courant[-CHEVAUCHEMENT_CARACTERES:] + "\n\n" + paragraphe
        else:
            chunk_courant = f"{chunk_courant}\n\n{paragraphe}" if chunk_courant else paragraphe
    if chunk_courant:
        chunks.append(chunk_courant)
    return chunks


async def ingerer_fichier(
    chemin: Path, *, organisme: str | None, titre: str | None, url: str | None
) -> int:
    texte = chemin.read_text(encoding="utf-8")
    chunks = decouper_en_chunks(texte)

    async with obtenir_session() as db:
        for i, chunk in enumerate(chunks):
            embedding = await generer_embedding(chunk, task_type="RETRIEVAL_DOCUMENT")
            db.add(ReferenceInstitutionnelle(
                document_source=chemin.name,
                document_titre=titre,
                document_url=url,
                organisme=organisme,
                chunk_index=i,
                contenu=chunk,
                embedding=embedding,
            ))
        await db.commit()

    print(f"{chemin.name} : {len(chunks)} fragment(s) indexé(s).")
    return len(chunks)


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fichier", type=Path, help="Un seul fichier .txt/.md à ingérer")
    parser.add_argument("--dossier", type=Path, help="Tous les .txt/.md d'un dossier")
    parser.add_argument("--organisme", default=None, help="FAO | ISRA | DAPSA | autre")
    parser.add_argument("--titre", default=None, help="Titre du document (fichier unique seulement)")
    parser.add_argument("--url", default=None, help="URL source, si disponible (fichier unique seulement)")
    args = parser.parse_args()

    if not args.fichier and not args.dossier:
        parser.error("Fournir --fichier ou --dossier.")

    fichiers = [args.fichier] if args.fichier else sorted(args.dossier.glob("*.[tm][xd]*"))
    if not fichiers:
        print("Aucun fichier .txt/.md trouvé.")
        return

    total = 0
    for fichier in fichiers:
        total += await ingerer_fichier(fichier, organisme=args.organisme, titre=args.titre, url=args.url)
    print(f"Terminé : {total} fragment(s) indexé(s) au total sur {len(fichiers)} fichier(s).")


if __name__ == "__main__":
    asyncio.run(main())
