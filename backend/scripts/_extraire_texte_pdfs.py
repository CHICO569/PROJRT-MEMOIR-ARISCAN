"""Extraction du texte des PDF du corpus AgriBot (4e revue, etape 3) — tourne avec le
Python systeme (pypdf installe la, pas dans le venv backend, meme pattern que
l'ingestion precedente du 2026-09-17 : extraction = outillage one-off, pas une
dependance runtime).

Nettoyage applique avant sauvegarde (demande explicite : retirer bibliographies,
sommaires, en-tetes/pieds de page, numeros de page avant le decoupage) :
- lignes de numero de page isolees (ex. "12", "Page 12", "- 12 -")
- lignes repetees sur beaucoup de pages (en-tetes/pieds de page constants)
- entrees de sommaire/table des matieres (motif "Titre .......... 12")
- tout ce qui suit un titre "Bibliographie"/"References"/"Liste des references"
  isole sur sa propre ligne (la bibliographie elle-meme n'apporte rien au RAG)

Produit un .txt par PDF a cote de son .pdf, plus un rapport des PDF sans texte
extractible (scannes) sur stdout, a reporter dans le message d'ingestion."""

import re
from pathlib import Path

from pypdf import PdfReader

CORPUS_DIR = Path(__file__).resolve().parent.parent / "data" / "AgriBot_Corpus"

MOTIF_NUMERO_PAGE = re.compile(r"^\s*(page\s*)?[-–]?\s*\d{1,4}\s*[-–]?\s*$", re.IGNORECASE)
MOTIF_SOMMAIRE = re.compile(r"\.{3,}\s*\d{1,4}\s*$")
MOTIF_TITRE_BIBLIO = re.compile(
    r"^\s*(bibliographie|r[ée]f[ée]rences?( bibliographiques?)?|liste des r[ée]f[ée]rences?|works cited)\s*$",
    re.IGNORECASE,
)


def nettoyer_pages(pages: list[str]) -> str:
    lignes_par_page = [p.splitlines() for p in pages]

    # En-têtes/pieds de page : une ligne identique (après strip) présente sur au moins
    # 40% des pages est du boilerplate, pas du contenu (trop rare pour être un vrai
    # hasard de rédaction sur un document de plusieurs pages).
    compte_lignes: dict[str, int] = {}
    for lignes in lignes_par_page:
        for ligne in set(l.strip() for l in lignes if l.strip()):
            compte_lignes[ligne] = compte_lignes.get(ligne, 0) + 1
    seuil_boilerplate = max(3, int(len(pages) * 0.4))
    boilerplate = {l for l, n in compte_lignes.items() if n >= seuil_boilerplate and len(l) < 120}

    lignes_gardees: list[str] = []
    for lignes in lignes_par_page:
        for ligne in lignes:
            l = ligne.strip()
            if not l:
                lignes_gardees.append("")
                continue
            if l in boilerplate:
                continue
            if MOTIF_NUMERO_PAGE.match(l):
                continue
            if MOTIF_SOMMAIRE.search(l):
                continue
            if MOTIF_TITRE_BIBLIO.match(l):
                # Bibliographie : on coupe tout ce qui suit, jusqu'à la fin du document.
                texte = "\n".join(lignes_gardees)
                return re.sub(r"\n{3,}", "\n\n", texte).strip()
            lignes_gardees.append(ligne)

    texte = "\n".join(lignes_gardees)
    return re.sub(r"\n{3,}", "\n\n", texte).strip()


def main() -> None:
    fichiers_pdf = sorted(CORPUS_DIR.glob("*/*.pdf"))
    print(f"{len(fichiers_pdf)} PDF trouvés.\n")

    scannes: list[str] = []
    for pdf_path in fichiers_pdf:
        try:
            reader = PdfReader(str(pdf_path))
            pages = [page.extract_text() or "" for page in reader.pages]
        except Exception as exc:
            print(f"ÉCHEC lecture : {pdf_path.name} ({exc})")
            scannes.append(pdf_path.name)
            continue

        texte_brut_total = sum(len(p) for p in pages)
        if texte_brut_total < 200:
            print(f"SCANNÉ (pas de texte extractible) : {pdf_path.name}")
            scannes.append(pdf_path.name)
            continue

        texte_propre = nettoyer_pages(pages)
        txt_path = pdf_path.with_suffix(".txt")
        txt_path.write_text(texte_propre, encoding="utf-8")
        print(f"{pdf_path.name} : {len(pages)} pages, {len(texte_propre)} caractères nettoyés -> {txt_path.name}")

    print(f"\n{len(fichiers_pdf) - len(scannes)} PDF extraits, {len(scannes)} scannés (ignorés) :")
    for nom in scannes:
        print(f"  - {nom}")


if __name__ == "__main__":
    main()
