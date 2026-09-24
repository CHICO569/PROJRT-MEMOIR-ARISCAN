"""Importe en masse les savoirs endogènes issus d'une enquête de terrain (CSV) —
méthodologie section 10.1 ("collecte des savoirs : entretiens, questionnaires,
enquêtes auprès des producteurs"). Complète POST /api/savoirs (une soumission à la
fois, via SavoirsFormPage.tsx) par un import groupé pour les résultats d'enquête déjà
compilés dans un fichier.

Format CSV attendu (en-têtes, ordre libre — colonnes manquantes tolérées, laissées
NULL) : culture, zone_geo, saison, probleme, pratique, resultat
Encodage : UTF-8. Séparateur : virgule (adapter --delimiter sinon, ex. ';' export Excel FR).

Usage : python -m scripts.import_savoirs_enquete --fichier enquete.csv
        python -m scripts.import_savoirs_enquete --fichier enquete.csv --delimiter ";"
"""

import argparse
import asyncio
import csv
from pathlib import Path

from app.database import obtenir_session
from app.models import SavoirEndogene
from app.routers.savoirs import _texte_pour_embedding
from app.schemas import SavoirEndogeneCreate
from app.services.embeddings import EmbeddingError, generer_embedding

CHAMPS_ATTENDUS = ["culture", "zone_geo", "saison", "probleme", "pratique", "resultat"]


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fichier", type=Path, required=True)
    parser.add_argument("--delimiter", default=",")
    args = parser.parse_args()

    with args.fichier.open(encoding="utf-8-sig", newline="") as f:
        lecteur = csv.DictReader(f, delimiter=args.delimiter)
        colonnes_absentes = [c for c in CHAMPS_ATTENDUS if c not in (lecteur.fieldnames or [])]
        if colonnes_absentes:
            print(f"Colonnes absentes du CSV (laissées vides) : {colonnes_absentes}")
        lignes = list(lecteur)

    if not lignes:
        print("Fichier vide, rien à importer.")
        return

    importes, echecs = 0, 0
    async with obtenir_session() as db:
        for i, ligne in enumerate(lignes, start=2):  # ligne 1 = en-têtes
            valeurs = {c: (ligne.get(c) or "").strip() or None for c in CHAMPS_ATTENDUS}
            payload = SavoirEndogeneCreate(**valeurs)
            texte = _texte_pour_embedding(payload)

            embedding = None
            if texte:
                try:
                    embedding = await generer_embedding(texte, task_type="RETRIEVAL_DOCUMENT")
                except EmbeddingError as exc:
                    print(f"  ligne {i} : échec embedding ({exc}) — savoir importé sans embedding.")
                    echecs += 1

            db.add(SavoirEndogene(**valeurs, embedding=embedding))
            importes += 1

        await db.commit()

    print(f"Terminé : {importes} savoir(s) importé(s) depuis {args.fichier.name} ({echecs} sans embedding).")


if __name__ == "__main__":
    asyncio.run(main())
