"""Calibration du seuil de similarité RAG (correction 2, revue AgriBot v2, 2026-09-24)
— rag.py::SEUIL_SIMILARITE = 0.75 était une valeur de départ non calibrée. Ce script
calcule la similarité cosinus réelle (top-1, corpus references_institutionnelles) pour
20 questions : 10 couvertes par le corpus ingéré, 10 clairement hors corpus (sujets
agricoles mais jamais ingérés — élevage, autres pays, autres filières). Propose un
seuil séparant les deux distributions.

Usage : python -m scripts.calibrer_seuil_rag
Résultat sauvegardé dans scripts/resultats_calibration_seuil_rag.md (pour le mémoire).
"""

import asyncio
import sys

sys.path.insert(0, ".")

from sqlalchemy import select

from app.database import _get_session_factory
from app.models import ReferenceInstitutionnelle
from app.services.embeddings import generer_embedding

QUESTIONS_COUVERTES = [
    "Comment calculer les besoins en engrais d'une culture ?",
    "Quelle est la formule FAO Penman-Monteith pour l'évapotranspiration ?",
    "Quels sont les principaux phytosanitaires utilisés en agriculture ?",
    "Comment gérer la fertilisation organique en agriculture ?",
    "Quelle est la densité de semis recommandée pour l'arachide ?",
    "Comment améliorer un sol sableux pauvre en fertilité ?",
    "Quel est le rendement moyen de l'arachide au Sénégal selon la DAPSA ?",
    "Comment cultiver le niébé au Sénégal ?",
    "Quelle est la stratégie nationale de développement de la petite irrigation au Sénégal ?",
    "Quels sont les facteurs de dégradation des terres du bassin arachidier ?",
]

QUESTIONS_NON_COUVERTES = [
    "Comment cultiver la vigne en Bourgogne ?",
    "Quelles sont les techniques d'élevage bovin laitier en Normandie ?",
    "Comment produire du café en Éthiopie ?",
    "Quelle est la meilleure race de poule pondeuse pour l'aviculture ?",
    "Comment cultiver le thé au Kenya ?",
    "Quelles sont les techniques de pisciculture en étang ?",
    "Comment fabriquer du fromage de chèvre artisanal ?",
    "Quelle est la réglementation européenne sur les OGM ?",
    "Comment cultiver des champignons de Paris en cave ?",
    "Quelles sont les techniques de permaculture urbaine à Paris ?",
]


async def similarite_max(db, question: str) -> float:
    embedding = await generer_embedding(question, task_type="RETRIEVAL_QUERY")
    distance = ReferenceInstitutionnelle.embedding.cosine_distance(embedding)
    resultat = await db.execute(
        select(distance.label("distance"))
        .where(ReferenceInstitutionnelle.embedding.is_not(None))
        .order_by(distance)
        .limit(1)
    )
    dist = resultat.scalar()
    return round(1 - dist, 4) if dist is not None else 0.0


async def main() -> None:
    async with _get_session_factory()() as db:
        scores_couvertes = []
        for q in QUESTIONS_COUVERTES:
            s = await similarite_max(db, q)
            scores_couvertes.append((q, s))
            print(f"[couverte]     {s:.4f}  {q}")

        scores_non_couvertes = []
        for q in QUESTIONS_NON_COUVERTES:
            s = await similarite_max(db, q)
            scores_non_couvertes.append((q, s))
            print(f"[non couverte] {s:.4f}  {q}")

    min_couvertes = min(s for _, s in scores_couvertes)
    max_non_couvertes = max(s for _, s in scores_non_couvertes)
    print(f"\nmin(couvertes) = {min_couvertes:.4f}")
    print(f"max(non couvertes) = {max_non_couvertes:.4f}")

    chevauchement = max_non_couvertes >= min_couvertes
    if chevauchement:
        seuil_propose = (min_couvertes + max_non_couvertes) / 2
        note = f"Chevauchement des deux groupes — seuil au milieu de la zone grise ({min_couvertes:.4f}–{max_non_couvertes:.4f})."
    else:
        seuil_propose = (min_couvertes + max_non_couvertes) / 2
        note = "Séparation nette entre les deux groupes."

    print(f"\nSeuil proposé : {seuil_propose:.4f}")
    print(note)

    with open("scripts/resultats_calibration_seuil_rag.md", "w", encoding="utf-8") as f:
        f.write("# Calibration du seuil de similarité RAG (2026-09-24)\n\n")
        f.write("Similarité cosinus (top-1, corpus `references_institutionnelles`, `mistral-embed`).\n\n")
        f.write("## Questions couvertes par le corpus ingéré\n\n")
        f.write("| Similarité | Question |\n|---|---|\n")
        for q, s in scores_couvertes:
            f.write(f"| {s:.4f} | {q} |\n")
        f.write("\n## Questions hors corpus (agricoles mais jamais ingérées)\n\n")
        f.write("| Similarité | Question |\n|---|---|\n")
        for q, s in scores_non_couvertes:
            f.write(f"| {s:.4f} | {q} |\n")
        f.write(f"\n## Résultat\n\nmin(couvertes) = {min_couvertes:.4f}\nmax(non couvertes) = {max_non_couvertes:.4f}\n\n")
        f.write(f"**{note}**\n\nSeuil proposé : **{seuil_propose:.4f}**\n\n")
        f.write("(Ancienne valeur non calibrée dans rag.py::SEUIL_SIMILARITE : 0.75)\n")

    print("\nRésultats sauvegardés dans scripts/resultats_calibration_seuil_rag.md")


asyncio.run(main())
