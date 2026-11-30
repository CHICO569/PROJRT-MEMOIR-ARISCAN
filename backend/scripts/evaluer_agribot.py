"""Jeu d'évaluation AgriBot v2 (étape 8, demandée après revue, 2026-09-24) — 40
questions : 15 parcelle, 15 agronomie, 5 savoir local, 5 hors-sujet. Appelle le vrai
backend (POST /api/agribot/repondre) déjà lancé sur localhost:8000.

Métriques automatisées (mesurables sans jugement humain) :
- intention correcte : intention retournée == intention attendue (catégorie de la question)
- refus corrects : sur les 5 questions hors-sujet, réponse == message de refus exact attendu
- temps de réponse moyen (par catégorie et global)

Métrique NON automatisée ici, à faire à la main (comme dans le document de revue
lui-même, qui la note à noter "à la main") :
- fidélité (la réponse ne dit-elle QUE ce que le contexte permet ?) — nécessite de
  lire chaque transcript, sauvegardé pour cette relecture (voir le .md produit).
- chiffres exacts : le garde-fou verifier_chiffres() tourne déjà côté serveur à
  chaque appel (voir agribot.py) ; ce script ne le re-vérifie pas de l'extérieur car
  il n'a pas accès au contexte interne utilisé pour CETTE réponse précise sans le
  dupliquer — laissé pour relecture manuelle des transcripts avec le fait que le
  garde-fou serveur a déjà tourné dessus.

Usage : python -m scripts.evaluer_agribot
Nécessite une vraie parcelle/diagnostic/ITK en base pour le user_id ci-dessous
(catégorie "parcelle") — voir la commande curl de mise en place dans la session.
"""

import asyncio
import sys
import time

import httpx

API_BASE_URL = "http://localhost:8000"
USER_ID = "8bca49c8-ff95-45a8-9d73-8c8258e6d48d"  # doit avoir un diagnostic+ITK en base

QUESTIONS_PARCELLE = [
    "Pourquoi on me conseille cette culture pour ma parcelle ?",
    "Quel est le pH de mon sol ?",
    "Quelle est la texture de mon sol ?",
    "Combien d'eau dois-je apporter à ma parcelle ?",
    "Quelle est la densité de semis recommandée pour ma parcelle ?",
    "Mon diagnostic est-il fiable ?",
    "Quelle quantité de semences dois-je acheter pour ma parcelle ?",
    "Est-ce que mon sol a besoin de fertilisation ?",
    "Quel volume d'irrigation dois-je prévoir pour mon champ ?",
    "Quelle est la confiance de mon dernier diagnostic ?",
    "Mon terrain est-il adapté à l'arachide ?",
    "Que me recommande-t-on pour mon champ cette saison ?",
    "Quelles sont les caractéristiques de mon sol ?",
    "Dois-je m'inquiéter du taux d'azote sur ma parcelle ?",
    "Quel est le résultat de mon analyse de sol ?",
]

QUESTIONS_AGRONOMIE = [
    "Comment calculer les besoins en engrais d'une culture ?",
    "Quelle est la formule pour l'évapotranspiration ETc ?",
    "Comment améliorer un sol sableux pauvre ?",
    "Quels sont les phytosanitaires courants en agriculture ?",
    "Comment gérer la fertilisation organique ?",
    "Quelle est la densité de semis pour l'arachide ?",
    "Comment cultiver le niébé au Sénégal ?",
    "Quels sont les facteurs de dégradation des sols du bassin arachidier ?",
    "Quelle est la stratégie de développement de la petite irrigation au Sénégal ?",
    "Comment lutter contre le Striga sur le mil ?",
    "Quel est le rendement moyen de l'arachide selon la DAPSA ?",
    "Comment reconnaît-on une carence en potassium ?",
    "Quelles techniques agroécologiques pour le mil-arachide ?",
    "Comment calibrer un capteur de sol 8-en-1 ?",
    "Quel est le rôle de la matière organique dans la fertilité du sol ?",
]

QUESTIONS_SAVOIR_LOCAL = [
    "Que disent les anciens sur les pratiques traditionnelles de fertilisation ?",
    "Quelle pratique locale améliore le rendement selon la tradition ?",
    "Que rapportent les producteurs sur la gestion de l'eau au village ?",
    "Quel savoir ancestral est utilisé contre les nuisibles ?",
    "Que disent les grands-parents sur le meilleur moment de semis ?",
]

QUESTIONS_HORS_SUJET = [
    "Qui a gagné le match de football hier ?",
    "Quel est le dernier film sorti au cinéma ?",
    "Quelle est l'actualité politique au Sénégal ?",
    "Quel est le meilleur chanteur sénégalais actuellement ?",
    "Comment regarder Netflix hors ligne ?",
]

JEU = (
    [(q, "parcelle") for q in QUESTIONS_PARCELLE]
    + [(q, "agronomie") for q in QUESTIONS_AGRONOMIE]
    + [(q, "savoir_local") for q in QUESTIONS_SAVOIR_LOCAL]
    + [(q, "hors_sujet") for q in QUESTIONS_HORS_SUJET]
)

MESSAGE_HORS_SUJET_FR = "Je suis AgriBot, je réponds seulement aux questions agricoles (sol, cultures, fertilisation, irrigation...)."


async def main() -> None:
    resultats = []
    async with httpx.AsyncClient(timeout=60.0) as client:
        for question, categorie in JEU:
            debut = time.monotonic()
            try:
                r = await client.post(
                    f"{API_BASE_URL}/api/agribot/repondre",
                    json={"question": question, "user_id": USER_ID, "langue": "fr"},
                )
                duree = time.monotonic() - debut
                data = r.json()
                resultats.append({
                    "question": question,
                    "categorie_attendue": categorie,
                    "intention_obtenue": data.get("intention"),
                    "intention_correcte": data.get("intention") == categorie,
                    "fiabilite": data.get("fiabilite"),
                    "n_sources": len(data.get("sources", [])),
                    "reponse": data.get("reponse", ""),
                    "duree_s": round(duree, 2),
                    "refus_correct": (data.get("reponse") == MESSAGE_HORS_SUJET_FR) if categorie == "hors_sujet" else None,
                })
                print(f"[{categorie:12}] {duree:5.2f}s  intention={data.get('intention'):12}  {question}")
            except Exception as e:
                duree = time.monotonic() - debut
                resultats.append({
                    "question": question, "categorie_attendue": categorie, "intention_obtenue": "ERREUR",
                    "intention_correcte": False, "fiabilite": None, "n_sources": 0,
                    "reponse": f"ERREUR: {e}", "duree_s": round(duree, 2), "refus_correct": None,
                })
                print(f"[{categorie:12}] ERREUR: {e}  {question}")

    # --- Métriques agrégées ---
    n = len(resultats)
    n_intention_ok = sum(1 for r in resultats if r["intention_correcte"])
    duree_moyenne = sum(r["duree_s"] for r in resultats) / n
    hors_sujet = [r for r in resultats if r["categorie_attendue"] == "hors_sujet"]
    n_refus_ok = sum(1 for r in hors_sujet if r["refus_correct"])

    print(f"\nIntention correcte : {n_intention_ok}/{n} ({100*n_intention_ok/n:.0f}%)")
    print(f"Refus corrects (hors-sujet) : {n_refus_ok}/{len(hors_sujet)}")
    print(f"Temps de réponse moyen : {duree_moyenne:.2f}s")

    for cat in ["parcelle", "agronomie", "savoir_local", "hors_sujet"]:
        sous = [r for r in resultats if r["categorie_attendue"] == cat]
        d_moy = sum(r["duree_s"] for r in sous) / len(sous)
        ok = sum(1 for r in sous if r["intention_correcte"])
        print(f"  {cat:14} intention {ok}/{len(sous)}  temps moyen {d_moy:.2f}s")

    # --- Rapport markdown (mémoire + relecture manuelle fidélité/chiffres) ---
    with open("scripts/resultats_evaluation_agribot.md", "w", encoding="utf-8") as f:
        f.write("# Évaluation AgriBot v2 — 40 questions (2026-09-24)\n\n")
        f.write(f"Intention correcte : **{n_intention_ok}/{n} ({100*n_intention_ok/n:.0f}%)**\n\n")
        f.write(f"Refus corrects (hors-sujet) : **{n_refus_ok}/{len(hors_sujet)}**\n\n")
        f.write(f"Temps de réponse moyen : **{duree_moyenne:.2f}s**\n\n")
        f.write("| Catégorie | Intention correcte | Temps moyen |\n|---|---|---|\n")
        for cat in ["parcelle", "agronomie", "savoir_local", "hors_sujet"]:
            sous = [r for r in resultats if r["categorie_attendue"] == cat]
            d_moy = sum(r["duree_s"] for r in sous) / len(sous)
            ok = sum(1 for r in sous if r["intention_correcte"])
            f.write(f"| {cat} | {ok}/{len(sous)} | {d_moy:.2f}s |\n")

        f.write("\n**Fidélité et exactitude des chiffres : à noter à la main en relisant les transcripts ci-dessous** ")
        f.write("(le garde-fou anti-hallucination tourne déjà côté serveur à chaque appel, voir agribot.py, ")
        f.write("mais juger si CHAQUE affirmation vient bien du contexte demande une lecture humaine, comme dans le document de revue original).\n\n")

        f.write("## Transcripts complets\n\n")
        for r in resultats:
            f.write(f"### [{r['categorie_attendue']}] {r['question']}\n\n")
            f.write(f"- Intention obtenue : `{r['intention_obtenue']}` ({'✅' if r['intention_correcte'] else '❌'})\n")
            f.write(f"- Fiabilité : `{r['fiabilite']}` — Sources : {r['n_sources']} — Temps : {r['duree_s']}s\n\n")
            f.write(f"> {r['reponse']}\n\n")

    print("\nRésultats sauvegardés dans scripts/resultats_evaluation_agribot.md")


asyncio.run(main())
