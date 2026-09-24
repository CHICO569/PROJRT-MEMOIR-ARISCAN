"""Calcule l'embedding des savoirs_endogenes existants qui n'en ont pas encore
(colonne embedding NULL) — rows créées avant la migration RAG, ou dont l'embedding
avait échoué à la création (voir routers/savoirs.py). Idempotent : ne retouche pas
les lignes déjà indexées.

Usage : python -m scripts.backfill_savoirs_embeddings
"""

import asyncio

from sqlalchemy import select

from app.database import obtenir_session
from app.models import SavoirEndogene
from app.routers.savoirs import _texte_pour_embedding
from app.schemas import SavoirEndogeneCreate
from app.services.embeddings import EmbeddingError, generer_embedding


async def main() -> None:
    async with obtenir_session() as db:
        resultat = await db.execute(select(SavoirEndogene).where(SavoirEndogene.embedding.is_(None)))
        savoirs = resultat.scalars().all()

        if not savoirs:
            print("Rien à faire : tous les savoirs ont déjà un embedding.")
            return

        indexes, ignores = 0, 0
        for savoir in savoirs:
            payload = SavoirEndogeneCreate(
                culture=savoir.culture,
                zone_geo=savoir.zone_geo,
                saison=savoir.saison,
                probleme=savoir.probleme,
                pratique=savoir.pratique,
                resultat=savoir.resultat,
            )
            texte = _texte_pour_embedding(payload)
            if not texte:
                ignores += 1
                continue
            try:
                savoir.embedding = await generer_embedding(texte, task_type="RETRIEVAL_DOCUMENT")
                indexes += 1
            except EmbeddingError as exc:
                print(f"  échec embedding pour savoir {savoir.id} : {exc}")

        await db.commit()
        print(f"Terminé : {indexes} savoir(s) indexé(s), {ignores} ignoré(s) (aucun champ textuel exploitable).")


if __name__ == "__main__":
    asyncio.run(main())
