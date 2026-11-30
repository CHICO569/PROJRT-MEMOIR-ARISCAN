# CLAUDE.md — AgriScan+

## Résumé en 5 lignes

1. AgriScan+ est une plateforme d'aide à la décision agricole pour le bassin arachidier (Kaolack-Saloum, Sénégal), réalisée pour un mémoire de Licence 3 AgroTIC (USSEIN).
2. Un **système multi-agents (SMA)** de fonctions Python diagnostique le sol d'une parcelle : SoilGrids, test pédologique manuel, capteur 8-en-1, végétation indicatrice (modèle BioCLIP), puis un agent de **fusion** arbitre les désaccords.
3. Un second SMA génère l'**itinéraire technique cultural (ITK)** : culture, fertilisation, irrigation, semis, validation, avec traçabilité ligne par ligne. Tous les calculs sont déterministes.
4. **AgriBot** est un assistant (Mistral + RAG sur 2422 fragments de documents agricoles) qui explique les résultats sans rien calculer.
5. Front React installable (PWA) ; backend FastAPI ; base Supabase (Postgres + pgvector).

> Documents de référence : `ETAT_PLATEFORME.md` (état détaillé et vérifié) et `docs/DOSSIER_TECHNIQUE.md` (préparation de la soutenance). En cas de doute, le code fait foi, puis `ETAT_PLATEFORME.md`.

## Arborescence commentée

```
App.tsx, index.tsx, index.html   Point d'entrée React, routes (HashRouter), menu, contexte d'authentification
supabaseClient.ts                Client Supabase côté navigateur
vite.config.ts                   Port 3001, proxy /api -> localhost:8000, PWA (Workbox)
pages/                           Pages. SoilAnalysisFlow.tsx = parcours d'analyse (page centrale) ; AIChatPage.tsx = AgriBot
components/                      LabSteps.tsx (tutoriels des tests de sol), BackButton.tsx, GeoScanner.tsx (non utilisé)
utils/, constants.tsx, types.ts  Utilitaires et données statiques
public/                          Icônes PWA, images, my_model/ (ancien modèle Teachable Machine, page /analyse-sol)
supabase/                        schema.sql + migrations/002..013 (à exécuter à la main dans Supabase)
Dockerfile, nginx.conf, docker-compose.yml   Conteneurs front (Nginx) et back
backend/
  app/main.py, config.py, database.py, models.py, schemas.py
  app/agents/                    LE SMA : soilgrids, pedologique, capteur, drone_ia, fusion (diagnostic) ;
                                 culture, fertilisation, irrigation, semis, validation (ITK) ; cultures_reference
  app/routers/                   Orchestration HTTP : analyse, diagnostic, itk, ia, drone, parcelles, historique, savoirs, agribot
  app/services/                  AgriBot (prompt, intention, contexte, post-contrôle, cartes, vidéos, conversation),
                                 rag, embeddings, mistral_chat, inférence BioCLIP, stockage, vidéos ITK
  modeles_ia/bioclip/            Tête de classification (joblib) + métriques de l'entraînement
  data/                          Corpus AgriBot (PDF ignorés par git), fiches maladies
  scripts/                       Ingestion RAG, calibration du seuil, évaluation AgriBot (outils ponctuels)
  tests/                         5 fichiers pytest
```

## Stack réelle (versions installées)

- **Backend** : Python 3.11, FastAPI 0.141, Uvicorn 0.53, Pydantic 2.13, SQLAlchemy 2.0 (async) + asyncpg, pgvector, httpx, scikit-learn 1.8.0 (figé), numpy, torch 2.14 (CPU), open_clip_torch 3.3, joblib, pytest.
- **IA** : BioCLIP (ViT-B/16 gelé) + régression logistique ; Mistral `ministral-8b-latest` (chat) et `mistral-embed` (1024 dimensions).
- **Front** : React 19, TypeScript 5.8, Vite 6, Tailwind 4, vite-plugin-pwa, react-router-dom 7 (HashRouter), Leaflet, framer-motion, @supabase/supabase-js.
- **Données** : Supabase (Postgres, Auth, Storage) ; API externes SoilGrids (ISRIC) et Open-Meteo.
- **Absents du code** (ne pas les citer comme utilisés) : Flask, Groq, MongoDB, Google Colab, MobileNetV2/Keras.

## Commandes

```bash
# Front (racine)
npm install
npm run dev          # http://localhost:3001
npm run build        # build de production dans dist/

# Back (depuis backend/) — Windows : venv\Scripts\activate
python -m venv venv
pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt
uvicorn app.main:app --reload --port 8000     # santé : GET /health

# Tests
python -m pytest -q                            # depuis backend/ : 50 tests

# Ingestion du corpus AgriBot (ponctuel, depuis backend/)
python -m scripts.ingest_corpus_agribot

# Docker
docker compose --env-file .env.local build frontend
docker compose up
```

Entraînement du modèle BioCLIP : le notebook et le jeu d'images ne sont **pas dans le dépôt** ; seuls la tête entraînée et les métriques le sont (`backend/modeles_ia/bioclip/`).

## Variables d'environnement (noms uniquement)

- `backend/.env` : `DATABASE_URL`, `MISTRAL_API_KEY`, `FRONTEND_ORIGINS`, `CORS_ORIGIN_REGEX`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `HF_MODEL_ID` (facultatif).
- `.env.local` (racine) : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`.

## Conventions du code

- Langue : français pour les commentaires, docstrings, messages et noms métier (`texture_finale`, `niveau_confiance`).
- Agents = **fonctions Python** qui renvoient un dictionnaire harmonisé (`source`, `texture`, `niveau_confiance` ∈ `faible` / `moyen` / `eleve`). Pas de classe d'agent. Ce sont les routeurs FastAPI qui les appellent et orchestrent.
- Un agent absent (`None`) est ignoré sans erreur ; une panne externe (SoilGrids, Open-Meteo) dégrade le résultat, elle ne le bloque pas.
- Chaque règle métier cite sa source (section de la méthodologie) en commentaire ; les seuils non sourcés sont marqués « à valider par un agronome ».
- Aucune valeur agronomique inventée : en cas de doute, renvoyer « non validé » plutôt qu'un chiffre.
- Le backend se connecte directement à Postgres (la RLS Supabase ne s'applique pas à lui) et ne vérifie aucun jeton : à garder en tête avant d'exposer une route.
- Les migrations SQL sont numérotées dans `supabase/migrations/` et lancées à la main.

## Règles à respecter

1. **Ne jamais modifier les jeux de données** : corpus AgriBot (`backend/data/`), images d'entraînement, catalogue CSV, fiches. Les corrections se font par script d'ingestion, pas en éditant les sources.
2. **Ne jamais committer de clé d'API ni de mot de passe** : `.env`, `.env.*` et `*.local` sont ignorés par git ; ne jamais écrire leurs valeurs dans le code, la documentation ou un message. Citer les noms de variables seulement.
3. **Règle de prudence N-P-K** : tant que le capteur n'est pas validé, aucune dose d'engrais chiffrée (agents Capteur, Fertilisation, garde-fous AgriBot).
4. **AgriBot ne calcule rien** : il reformule les résultats des agents.
5. Pas de commit ni de fusion de branche sans l'accord explicite du propriétaire du projet. Étapes courtes, une chose à la fois ; garder le style visuel actuel ; proposer une maquette avant un changement d'interface.
6. Lancer `python -m pytest -q` (backend) avant de déclarer une modification terminée ; ne pas affirmer qu'une fonction marche sans l'avoir exécutée.
