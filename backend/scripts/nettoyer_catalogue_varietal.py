"""Nettoie le texte OCR du Catalogue_varietal_Senegal.pdf dans references_institutionnelles.

Deux défauts réels (bug trouvé 2026-10-08, AgriBot citait « variété 1086 » au lieu de
73-33) : (1) chaque nom de variété est répété 4 fois par l'extraction ("73 73 73 73-- --33
33 33 33") ; (2) le champ « NOM DE LA LIGNEE » (code interne de sélection, ex. 1086) est
pris par le modèle pour le nom de la variété. Les embeddings ne sont pas recalculés
(le sens des fragments ne change pas). Idempotent. Usage : python scripts/nettoyer_catalogue_varietal.py [--appliquer]
"""

import asyncio
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import text  # noqa: E402

from app.database import _get_session_factory  # noqa: E402

DOCUMENT = "Catalogue_varietal_Senegal.pdf"
LIBELLE_LIGNEE = "CODE INTERNE DE LIGNEE (n'est PAS le nom de la variété)"


def _segment_propre(segment: str) -> str | None:
    mots = segment.split()
    if len(mots) >= 4 and len(mots) % 4 == 0:
        n = len(mots) // 4
        groupe = mots[:n]
        if mots == groupe * 4:
            return " ".join(groupe)
    return None


def nettoyer_nom_variete(nom_brut: str) -> str | None:
    nom = nom_brut.strip().lstrip(": ").strip()
    segments = [s.strip() for s in re.split(r"\s*-\s*-\s*-\s*-?|\s*--\s*--\s*", nom)]
    propres = [_segment_propre(s) for s in segments if s]
    if not propres or any(p is None for p in propres):
        return None
    return "-".join(propres)


def nettoyer_contenu(contenu: str) -> str:
    def remplacer(m: re.Match) -> str:
        propre = nettoyer_nom_variete(m.group(2))
        return f"{m.group(1)}{propre}" if propre else m.group(0)

    contenu = re.sub(r"(NOM DE LA VARIETE\s*:+\s*)([^\n]*?)(?=\s{3,}|\n|$)", remplacer, contenu)
    return contenu.replace("NOM DE LA LIGNEE", LIBELLE_LIGNEE) if LIBELLE_LIGNEE not in contenu else contenu


async def main(appliquer: bool) -> None:
    async with _get_session_factory()() as db:
        lignes = (await db.execute(
            text("select id, contenu from references_institutionnelles where document_source = :d"), {"d": DOCUMENT}
        )).all()
        modifies = 0
        for id_, contenu in lignes:
            nouveau = nettoyer_contenu(contenu)
            if nouveau == contenu:
                continue
            modifies += 1
            if appliquer:
                await db.execute(
                    text("update references_institutionnelles set contenu = :c where id = :i"),
                    {"c": nouveau, "i": id_},
                )
            elif modifies <= 3:
                for m in re.finditer(r"NOM DE LA VARIETE[^\n]{0,60}", nouveau):
                    print("   ", m.group(0))
        if appliquer:
            await db.commit()
        print(f"{modifies}/{len(lignes)} fragment(s) {'modifiés' if appliquer else 'à modifier (dry-run)'}.")


if __name__ == "__main__":
    asyncio.run(main("--appliquer" in sys.argv))
