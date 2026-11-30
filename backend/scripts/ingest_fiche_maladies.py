"""Ingestion des fiches RAG maladies/ravageurs (niveau [SCIENTIFIQUE]) — fournies par
l'utilisateur sous forme de JSON structuré (symptômes, conditions favorables, lutte,
matières actives SANS dose, sources citées, niveau_confiance par fiche). Un fragment
par maladie/ravageur, texte formaté pour rester lisible une fois cité par AgriBot
(voir agribot_prompt.py::DIAGNOSTIC DE MALADIES).

Le statut "brouillon à valider" du fichier source est délibérément inclus DANS le
texte ingéré (pas juste documenté à côté) — cohérent avec le principe déjà établi
cette session de ne jamais cacher une incertitude à l'utilisateur final : si AgriBot
cite une fiche "brouillon, niveau de confiance moyen", il doit pouvoir le dire.

Usage : python -m scripts.ingest_fiche_maladies
"""

import asyncio
import json
from pathlib import Path

from app.database import obtenir_session
from app.models import ReferenceInstitutionnelle
from app.services.embeddings import generer_embedding

FICHIER = Path(__file__).resolve().parent.parent / "data" / "fiches_maladies" / "fiche_maladies_tomate.json"


def _resoudre_sources(ids_sources: list[str], toutes_sources: dict[str, dict]) -> str:
    refs = [toutes_sources[sid]["reference"] for sid in ids_sources if sid in toutes_sources]
    return "; ".join(refs) if refs else "non précisées"


def _resoudre_noms(codes: list[str], fiches_par_code: dict[str, dict]) -> str:
    noms = [fiches_par_code[c]["nom_fr"] for c in codes if c in fiches_par_code]
    return ", ".join(noms) if noms else ""


def construire_texte_fiche(fiche: dict, fiches_par_code: dict, toutes_sources: dict, statut_brouillon: str) -> str:
    lutte = fiche["lutte"]
    confondre = _resoudre_noms(fiche.get("ne_pas_confondre_avec", []), fiches_par_code)

    lignes = [
        f"Maladie/ravageur de la tomate : {fiche['nom_fr']} ({fiche['agent']}) — type : {fiche['type']}.",
        f"Organes touchés : {', '.join(fiche['organes'])}.",
        "Symptômes : " + " ".join(fiche["symptomes"]),
    ]
    if confondre:
        lignes.append(f"Ne pas confondre avec : {confondre} — voir les questions de diagnostic ci-dessous pour différencier.")
    lignes.append(f"Conditions favorables : {fiche['conditions_favorables']}.")
    lignes.append(f"Période au Sénégal : {fiche['periode_senegal']}.")

    if lutte.get("prevention"):
        lignes.append("Prévention : " + "; ".join(lutte["prevention"]) + ".")
    if lutte.get("culturale"):
        lignes.append("Mesures culturales : " + "; ".join(lutte["culturale"]) + ".")
    if lutte.get("biologique"):
        lignes.append("Lutte biologique : " + "; ".join(lutte["biologique"]) + ".")
    if lutte.get("chimique_matieres_actives"):
        lignes.append(
            "Matières actives chimiques homologuées (sans dose — voir étiquette CSP/CILSS et agent DRDR/DPV pour la dose exacte) : "
            + ", ".join(lutte["chimique_matieres_actives"]) + "."
        )
    if lutte.get("avertissement_chimique"):
        lignes.append(f"Avertissement : {lutte['avertissement_chimique']}")

    if fiche.get("questions_diagnostic"):
        lignes.append("Questions pour affiner le diagnostic si doute : " + " / ".join(fiche["questions_diagnostic"]))

    lignes.append(
        f"Niveau de confiance de cette fiche : {fiche['niveau_confiance']} ({statut_brouillon})."
    )
    lignes.append("Sources : " + _resoudre_sources(fiche.get("sources", []), toutes_sources))

    return "\n".join(lignes)


async def main() -> None:
    data = json.loads(FICHIER.read_text(encoding="utf-8"))
    fiches = data["fiches"]
    fiches_par_code = {f["code"]: f for f in fiches}
    toutes_sources = {s["id"]: s for s in data["sources"]}
    statut_brouillon = data["meta"]["statut"]

    async with obtenir_session() as db:
        for fiche in fiches:
            texte = construire_texte_fiche(fiche, fiches_par_code, toutes_sources, statut_brouillon)
            embedding = await generer_embedding(texte, task_type="RETRIEVAL_DOCUMENT")
            db.add(ReferenceInstitutionnelle(
                document_source="fiche_maladies_tomate.json",
                document_titre=f"Fiche maladie tomate : {fiche['nom_fr']}",
                document_url=None,
                organisme="Fiche RAG AgriBot (brouillon interne, sources multiples citées dans le contenu)",
                zone="Sénégal",
                chunk_index=0,
                contenu=texte,
                embedding=embedding,
            ))
            print(f"{fiche['code']} ({fiche['nom_fr']}) : 1 fragment indexé.")
        await db.commit()

    print(f"\nTerminé : {len(fiches)} fiches maladies/ravageurs tomate indexées.")


if __name__ == "__main__":
    asyncio.run(main())
