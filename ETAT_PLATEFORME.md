# ÉTAT DE LA PLATEFORME AgriScan+ — version actuelle

> Document de référence pour un assistant IA qui n'a **pas accès au code**.
> Établi le **2026-10-10**, **mis à jour le 2026-10-11** après les commits `2d9ac2a` (BioCLIP, initialisation SoilGrids), `0ad9816` (végétation dans la fusion) et `cd88624` (nouvel arbitrage), sur la branche `agribot-v2`, par lecture directe du code, des migrations, des tests et de la base.
> L'arbre de travail est propre : tout ce qui est décrit ici est commité.
> Conventions :
> - `(fichier :: fonction)` = endroit où le fait est vérifiable.
> - **[À CONFIRMER]** = fait non vérifiable dans le code ; hypothèse indiquée.
> - Aucune valeur de clé ou de secret n'est écrite ici, seulement les noms de variables.

---

## 1. FICHE D'IDENTITÉ

| Élément | Contenu |
|---|---|
| Nom | AgriScan+ |
| Cadre | Mémoire de Licence 3 AgroTIC, USSEIN, 2025-2026 |
| Objectif | 1) Diagnostiquer le sol d'une parcelle en croisant plusieurs sources (SoilGrids, tests manuels, capteur 8-en-1, végétation indicatrice). 2) En déduire un itinéraire technique cultural (ITK) : culture, fertilisation, irrigation, semis. 3) Expliquer les résultats via un assistant conversationnel (AgriBot) en français et en wolof. |
| Zone visée | Bassin arachidier du Sénégal (Kaolack-Saloum) ; 5 cultures de référence : arachide, mil, sorgho, niébé, maïs (`backend/app/agents/cultures_reference.py :: CULTURES`) |
| Utilisateurs cibles | Producteurs et conseillers agricoles, sur smartphone (application web installable, PWA) |
| Architecture | Front React (PWA) → API FastAPI (agents Python) → Supabase Postgres + pgvector ; APIs externes SoilGrids, Open-Meteo, Mistral |

### État général

| Fonction | État | Détail |
|---|---|---|
| Diagnostic « petite surface » (photos de végétation facultatives → capteur → test pédologique facultatif → fusion → ITK) | ✅ Réel | `pages/SoilAnalysisFlow.tsx :: lancerDiagnostic` |
| Diagnostic « grande surface » (4 coins GPS → photos → capteur → test pédologique → fusion → ITK) | ✅ Réel, **une seule zone** | Mêmes appels que la petite surface ; la surface est calculée à partir des 4 coins relevés par le GPS du téléphone |
| Initialisation SoilGrids dès l'ouverture de l'analyse | ✅ Réel | `backend/app/routers/analyse.py :: initialiser_analyse` ; la fusion complète ensuite le même diagnostic |
| Génération de l'ITK (5 agents) + traçabilité | ✅ Réel | `backend/app/routers/itk.py :: post_itk` ; la traçabilité inclut maintenant la règle d'arbitrage du diagnostic |
| Classification IA des photos de végétation (BioCLIP) | ✅ Réel | `POST /api/ia/espece` (`backend/app/routers/ia.py`) |
| Confirmation de l'espèce par l'utilisateur puis envoi à la fusion | ✅ Branché | Composant `ConfirmationEspeces` ; champ `especes_observees` de `POST /api/diagnostic/fusion` |
| Arbitrage de la fusion | ✅ Deux hiérarchies (texture / pH), trois niveaux de désaccord | `backend/app/agents/fusion_agent.py` (voir §4.4) |
| Zonage drone (DBSCAN → zones homogènes) | 🟡 Backend seul | Route existante (`backend/app/routers/drone.py`), jamais appelée par le front |
| Écrans simulés de la grande surface (scan « 37 zones », grille de fertilité) | ⚠️ Toujours dans le code mais **hors du parcours** | Un commentaire du front les dit conservés « jusqu'à leur suppression (étape 6) » |
| Capteur 8-en-1 | 🟡 Saisie manuelle | Aucune liaison matérielle ; **les champs sont préremplis de valeurs fictives** (pH 6,2, humidité 45, N 40, P 20, K 30, conductivité 0,8) envoyées comme mesures si l'utilisateur ne les modifie pas |
| AgriBot (RAG + garde-fous + historique + cartes de variétés) | ✅ Réel | `backend/app/routers/agribot.py :: post_repondre` |
| Carte des parcelles | ✅ Réel (points, pas de polygones) | `pages/InteractiveMapPage.tsx` + `GET /api/historique/carte` |
| Savoirs endogènes (saisie, lecture, votes) | ✅ Réel, mais table vide | 0 ligne en base au 2026-10-10 |
| Mode hors-ligne | 🟡 Partiel | Cache PWA de l'application seulement ; pas de synchronisation des données (voir §9.4) |

Contenu réel de la base au 2026-10-10 (comptage en lecture seule) : `references_institutionnelles` = **2422 fragments** issus de **40 documents**, `ressources_video` = **91 vidéos**, toutes les autres tables (parcelles, diagnostics, itk, savoirs, conversations…) = **0 ligne**.

---

## 2. STACK ET OUTILS

Versions = versions **installées** (venv backend, `node_modules`), sauf mention contraire.

### Backend

| Outil | Version | Rôle exact dans AgriScan+ | Fichier(s) |
|---|---|---|---|
| Python | 3.11.9 (venv) ; image Docker `python:3.11-slim` | Langage du backend | `backend/Dockerfile` |
| FastAPI | 0.141.1 | API REST, 9 routeurs | `backend/app/main.py`, `backend/app/routers/*.py` |
| Uvicorn | 0.53.0 | Serveur ASGI | `backend/Dockerfile` (CMD) |
| Pydantic / pydantic-settings | 2.13.5 | Validation des entrées/sorties ; lecture du `.env` | `backend/app/schemas.py`, `backend/app/config.py` |
| SQLAlchemy (async) | 2.0.53 | ORM, requêtes asynchrones | `backend/app/models.py`, `backend/app/database.py` |
| asyncpg | 0.31.0 | Pilote Postgres asynchrone | `backend/app/database.py :: _get_engine` |
| pgvector (Python) | 0.5.0 | Type `Vector(1024)` + distance cosinus | `backend/app/models.py`, `backend/app/services/rag.py` |
| httpx | 0.28.1 (non figé dans requirements) | Appels HTTP vers SoilGrids, Open-Meteo, Mistral | `agents/soilgrids_agent.py`, `agents/irrigation_agent.py`, `services/http_client.py` |
| scikit-learn | 1.8.0 (figé dans requirements : version d'entraînement de la tête BioCLIP) | DBSCAN (zonage drone) + régression logistique (tête BioCLIP) | `agents/drone_ia_agent.py`, `modeles_ia/bioclip/bioclip_classifier.joblib` |
| numpy | 2.4.6 (non figé) | Calcul matriciel | `agents/drone_ia_agent.py` |
| supabase (Python) | 2.31.0 (non figé) | Upload des médias dans Supabase Storage | `services/storage_service.py` |
| python-multipart | non figé | Upload de fichiers (photos, médias) | `routers/ia.py`, `routers/drone.py`, `routers/savoirs.py` |

### IA et LLM

| Outil | Version | Rôle | Fichier(s) |
|---|---|---|---|
| BioCLIP (`hf-hub:imageomics/bioclip`, ViT-B/16) | téléchargé depuis Hugging Face au 1er appel | Extraire les caractéristiques d'une photo de végétation | `services/drone_inference_service.py :: _charger_bioclip` |
| open_clip_torch | 3.3.0 | Charger BioCLIP | idem |
| torch (CPU) | 2.14.1 | Inférence BioCLIP | idem |
| joblib | 1.6.0 (non figé) | Charger la tête de classification | idem |
| transformers + pillow | pillow 12.3.0 ; transformers non figé | Repli : modèle Hugging Face générique si `HF_MODEL_ID` est défini et que BioCLIP est absent | `services/drone_inference_service.py :: _charger_modele` |
| Mistral `ministral-8b-latest` | API REST | Génération des réponses d'AgriBot | `services/mistral_chat.py :: MISTRAL_CHAT_MODEL` |
| Mistral `mistral-embed` | API REST, vecteurs de 1024 dimensions | Embeddings RAG (questions, documents, savoirs) | `services/embeddings.py :: MISTRAL_EMBED_MODEL` |

### Base de données

| Outil | Version | Rôle | Fichier(s) |
|---|---|---|---|
| Supabase (Postgres managé) | [À CONFIRMER version Postgres] | Base principale + Auth (comptes) + Storage (médias) | `supabase/schema.sql`, `supabase/migrations/002…013` |
| Extension `vector` (pgvector) | côté serveur [À CONFIRMER version] | Recherche par similarité cosinus, index HNSW | `supabase/migrations/002_rag.sql`, `013_hnsw_indexes.sql` |

### Front

| Outil | Version | Rôle | Fichier(s) |
|---|---|---|---|
| React / React DOM | 19.2.3 | Interface | `index.tsx`, `App.tsx`, `pages/*.tsx` |
| TypeScript | 5.8.3 | Typage | `tsconfig.json` |
| Vite | 6.4.1 | Serveur de dev (port 3001) + build ; proxy `/api` → `localhost:8000` | `vite.config.ts` |
| Tailwind CSS (+ `@tailwindcss/vite`) | 4.3.3 | Styles | `vite.config.ts`, `index.css` |
| vite-plugin-pwa (Workbox) | 1.2.0 | Manifest + service worker (installation, cache) | `vite.config.ts :: VitePWA` |
| react-router-dom | 7.12.0 | Routage (HashRouter, URL en `#/…`) | `App.tsx` |
| framer-motion | 12.24.8 | Animations de transition | `App.tsx :: PageTransition`, pages |
| lucide-react | ^0.562 | Icônes | pages |
| @supabase/supabase-js | 2.89.0 | Authentification côté navigateur | `supabaseClient.ts`, `App.tsx`, `pages/AuthPage.tsx` |
| @emailjs/browser | ^4.4.1 | Envoi du code OTP par e-mail à l'inscription | `pages/AuthPage.tsx :: sendRealEmail` |
| @tensorflow/tfjs + @teachablemachine/image | ^4.22 / ^0.8.5 | Ancienne page `/analyse-sol` uniquement (modèle local `public/my_model/`) | `pages/SoilAnalysisPage.tsx` |

### Cartographie et APIs externes

| Outil | Version | Rôle | Fichier(s) |
|---|---|---|---|
| Leaflet + react-leaflet | 1.9.4 / ^5.0 | Carte des parcelles (cercles colorés par niveau de confiance) | `pages/InteractiveMapPage.tsx` |
| SoilGrids v2.0 (ISRIC) | `https://rest.isric.org/soilgrids/v2.0/properties/query` | Texture, pH, carbone, azote, CEC à partir du GPS | `agents/soilgrids_agent.py :: query_soilgrids` |
| Open-Meteo | `https://api.open-meteo.com/v1/forecast` | ET0 FAO et pluie du jour | `agents/irrigation_agent.py :: _query_open_meteo_et0_pluie` |
| Access Agriculture (catalogue) | 91 vidéos en base | Suggestions vidéo (wolof/français) | `services/agribot_videos.py`, `services/itk_videos.py` |

### Déploiement et tests

| Outil | Version | Rôle | Fichier(s) |
|---|---|---|---|
| Docker / Docker Compose | images `python:3.11-slim`, `node:20-alpine`, `nginx:alpine` | 2 conteneurs : backend (8000) et frontend (3001→80) | `backend/Dockerfile`, `Dockerfile`, `docker-compose.yml` |
| Nginx | `nginx:alpine` | Sert le build statique du front | `nginx.conf` |
| ngrok | (outil externe) | Tests sur téléphone en 4G ; regex CORS dédiée | `backend/app/config.py :: cors_origin_regex`, `vite.config.ts :: allowedHosts` |
| pytest 9.1.1 + pytest-asyncio 1.4.0 | 50 tests backend | `backend/tests/`, `backend/pytest.ini` |

---

## 3. ARBORESCENCE

```
C:\agriscan+
├── App.tsx                     # Routes, en-tête/menu, contexte Auth (useAuth, mode démo), thème clair/sombre
├── index.tsx / index.html      # Point d'entrée React
├── index.css                   # Styles globaux
├── supabaseClient.ts           # Client Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
├── vite.config.ts              # Port 3001, proxy /api, PWA Workbox, découpage des bundles
├── constants.tsx, types.ts     # Données statiques (marketplace, cultures front) et types
├── fflineSync.ts               # File d'attente hors-ligne (localStorage) — importé nulle part (code mort)
├── Dockerfile, nginx.conf      # Image du front (build Vite puis Nginx)
├── docker-compose.yml          # Orchestration backend + frontend
├── README.md                   # Obsolète (voir §15)
├── components/
│   ├── LabSteps.tsx            # Tutoriels des 7 tests pédologiques manuels (fiche, explorateur, modale)
│   ├── BackButton.tsx          # Bouton retour
│   └── GeoScanner.tsx          # Tracé GPS d'un polygone — importé nulle part
├── pages/
│   ├── HomePage.tsx            # Accueil, carte « dernier diagnostic »
│   ├── SoilAnalysisFlow.tsx    # Parcours d'analyse complet (petite + grande surface) — PAGE CENTRALE
│   ├── AIChatPage.tsx          # AgriBot (chat, historique, voix FR)
│   ├── InteractiveMapPage.tsx  # Carte Leaflet des parcelles réelles
│   ├── KnowledgePage.tsx       # Savoirs locaux (liste, filtres, votes)
│   ├── SavoirsFormPage.tsx     # Formulaire d'ajout d'un savoir endogène
│   ├── AdminDashboardPage.tsx  # « Académie » (/formations) : cours IA + tutoriels pédologiques
│   ├── AuthPage.tsx            # Connexion / inscription (OTP e-mail)
│   ├── ResetPasswordPage.tsx   # Réinitialisation du mot de passe
│   ├── ProfilePage.tsx         # Profil utilisateur
│   ├── SoilAnalysisPage.tsx    # Ancienne analyse Teachable Machine (/analyse-sol), plus dans le menu
│   ├── DensityCalculatorPage.tsx, MarketplacePage.tsx  # Non routées (code mort)
│   └── AuthContext.tsx         # Ancien contexte d'auth localStorage — importé nulle part
├── public/
│   ├── icon-192.png, icon-512.png   # Icônes PWA
│   ├── images/*.webp           # Illustrations accueil petite/grande surface
│   └── my_model/               # Modèle Teachable Machine (5 classes de sol) pour /analyse-sol
├── utils/                      # deviceFingerprint.ts (inscription), geoUtils.ts (GeoScanner)
├── supabase/
│   ├── schema.sql              # Tables de base + RLS + vue savoirs_avec_score
│   └── migrations/002…013      # RAG, zonage drone, traçabilité, médias, AgriBot, index HNSW
└── backend/
    ├── Dockerfile, requirements.txt, pytest.ini, .env.example
    ├── app/
    │   ├── main.py             # Création de l'app, CORS, gestion d'erreurs BD, chauffe au démarrage
    │   ├── config.py           # Variables d'environnement (Settings)
    │   ├── database.py         # Moteur SQLAlchemy créé à la demande, sessions
    │   ├── models.py           # 12 modèles ORM (tables + vue)
    │   ├── schemas.py          # Schémas Pydantic des requêtes
    │   ├── agents/             # LE SMA (fonctions Python pures, sauf SoilGrids/Irrigation qui appellent le réseau)
    │   │   ├── soilgrids_agent.py, pedologique_agent.py, capteur_agent.py
    │   │   ├── drone_ia_agent.py, fusion_agent.py
    │   │   ├── culture_agent.py, fertilisation_agent.py, irrigation_agent.py, semis_agent.py, validation_agent.py
    │   │   └── cultures_reference.py   # Référentiel des 5 cultures (Kc, densité, PMG, besoins NPK…)
    │   ├── routers/            # Orchestration HTTP : analyse.py [NOUVEAU], diagnostic.py, itk.py,
    │   │                       # ia.py [NOUVEAU], drone.py, parcelles.py, historique.py, savoirs.py, agribot.py
    │   └── services/           # RAG, embeddings, chat Mistral, garde-fous AgriBot, vidéos, stockage, inférence IA
    ├── modeles_ia/bioclip/     # Tête de classification + métriques 
    ├── data/                   # Corpus AgriBot (PDF ignorés par git, CSV/SQL/TXT versionnés), fiches maladies tomate
    ├── scripts/                # Ingestion RAG, calibration du seuil, évaluation AgriBot (outils ponctuels)
    └── tests/                  # 5 fichiers de tests pytest (dont test_bioclip_integration.py)
```

---

## 4. LE SMA : COMMENT IL EST CONÇU

### 4.1 Vue d'ensemble

Les « agents » sont des **fonctions Python** (pas des classes, pas de processus indépendants). Ils ne se parlent jamais directement : ce sont les **routeurs FastAPI** qui les appellent dans un ordre fixe et se passent les résultats (des dictionnaires Python).

```mermaid
flowchart TB
  subgraph FRONT["Front PWA (SoilAnalysisFlow.tsx)"]
    UI[Saisie terrain]
  end

  subgraph DIAG["SMA Diagnostic — routers/diagnostic.py :: post_diagnostic_fusion"]
    SG[Agent SoilGrids<br/>query_soilgrids]
    PE[Agent Pédologique<br/>evaluer_test_pedologique]
    CA[Agent Capteur<br/>evaluer_mesures_capteur]
    DR[Agent Drone/IA<br/>agreger_especes_observees<br/>classifier_image_unique]
    FU[Agent Fusion<br/>fusionner_diagnostics]
    SG --> FU
    PE --> FU
    CA --> FU
    DR --> FU
  end

  subgraph ITK["SMA ITK — routers/itk.py :: post_itk"]
    CU[Agent Culture<br/>recommander_cultures]
    FE[Agent Fertilisation<br/>calculer_fertilisation]
    IR[Agent Irrigation<br/>calculer_besoin_irrigation]
    SE[Agent Semis<br/>calculer_semis]
    VA[Agent Validation<br/>valider_itk]
    CU --> FE --> IR --> SE --> VA
  end

  UI -- "POST /api/diagnostic/fusion" --> DIAG
  FU -- "texture_finale, confiance (renvoyés au front)" --> UI
  UI -- "POST /api/itk (le front recopie texture, pH, NPK)" --> ITK
  SG -. HTTP .-> ISRIC[(SoilGrids ISRIC)]
  IR -. HTTP .-> OM[(Open-Meteo)]
  FU --> DB[(Supabase: diagnostics)]
  VA --> DB2[(Supabase: itk + tracabilite_itk)]
```

Point clé : **le passage du diagnostic à l'ITK se fait par le front**. Le backend ne chaîne pas les deux SMA ; le navigateur reçoit la fusion puis renvoie lui-même `texture_finale`, `ph`, `npk_disponible` à `POST /api/itk` (`pages/SoilAnalysisFlow.tsx :: lancerDiagnostic`).

### 4.2 Fiche de chaque agent

Valeurs de confiance utilisées partout : `"faible"`, `"moyen"`, `"eleve"`.

#### Agents de diagnostic

| Agent | Fichier / fonction | Entrées | Sorties (structure exacte) | Règles appliquées | Appelé par |
|---|---|---|---|---|---|
| SoilGrids | `agents/soilgrids_agent.py :: query_soilgrids` (async) | `lat`, `lon` | `{source:"soilgrids", lat, lon, profondeur_texture:"0-5cm", profondeur_fertilite, texture:{argile_pct, sable_pct, limon_pct}, ph, carbone_organique_g_kg, azote_total_g_kg, cec_cmol_kg, proprietes_manquantes:[…], niveau_confiance}` | Texture sur 0-5 cm ; fertilité = moyenne pondérée 0-5/5-15/15-30 cm (poids 5/10/15) ; facteur de conversion lu dans la réponse de l'API (`d_factor`). Confiance : 0 propriété manquante sur 7 → eleve ; ≤ 2 → moyen ; sinon faible. Lève `SoilGridsError` en cas d'échec réseau. | `routers/diagnostic.py :: post_diagnostic_fusion`, `routers/analyse.py :: initialiser_analyse`, `GET /api/diagnostic/soilgrids` |
| Pédologique | `agents/pedologique_agent.py :: evaluer_test_pedologique` | `texture_manuelle` ∈ {sableux, limoneux, argileux, sablo-argileux} (obligatoire) ; optionnels : `sedimentation_pct`, `infiltration_mm_h`, `ressuyage` ∈ {rapide, moyen, lent}, `couleur_sol` | `{source:"pedologique", texture:{classe, argile_pct_estime}, infiltration_mm_h, ressuyage, couleur_sol, proprietes_manquantes, niveau_confiance}` | Confiance selon le nombre de tests complémentaires faits (4 au total) : 0 manquant → eleve ; ≤ 2 manquants → moyen ; sinon faible. Valeur hors catégorie → `PedologiqueError` (HTTP 422). | `post_diagnostic_fusion` (seulement si `test_pedologique` est fourni) |
| Capteur 8-en-1 | `agents/capteur_agent.py :: evaluer_mesures_capteur` | 8 mesures optionnelles : ph, humidite_pct, temperature_c, azote/phosphore/potassium_mg_kg, conductivite_electrique_ms_cm, luminosite_lux | `{source:"capteur", mesures:{ph, humidite_pct, temperature_c, conductivite…, luminosite…}, npk_indicatif:{azote_mg_kg:{valeur, indicatif_non_valide:true}, …}, anomalies:[{champ, valeur_recue, plage_attendue}], proprietes_manquantes, niveau_confiance}` | Plages plausibles (`PLAGES_PLAUSIBLES`, ex. pH 3-10, NPK 0-1000 mg/kg) : une valeur hors plage est écartée et signalée, jamais d'erreur. **N-P-K toujours marqués `indicatif_non_valide: true`** et sortis des mesures « fiables ». Confiance : 0 problème → eleve ; ≤ 2 → moyen ; sinon faible. | `post_diagnostic_fusion`, `POST /api/diagnostic/capteur` |
| Drone/IA — photo unique | `agents/drone_ia_agent.py :: classifier_image_unique` | octets d'une image (ou `None`) | `{source:"drone_ia", statut:"ok"|"modele_non_disponible", espece_identifiee, score_classification, alternatives:[top-3], texture:{classe}, niveau_confiance}` | Score ≥ 0,85 → eleve ; ≥ 0,65 → moyen ; sinon faible (et alors **aucune texture**). Texture déduite via `TABLE_ESPECE_TEXTURE`. Sans modèle ou en cas d'erreur → `modele_non_disponible`, jamais d'espèce inventée. | `POST /api/ia/espece` (une photo à la fois) |
| Drone/IA — plusieurs photos | `agents/drone_ia_agent.py :: agreger_especes_observees` | liste `[{espece, confiance, source}]` (`source` = `"ia"` si l'utilisateur a confirmé la 1re proposition du modèle, `"corrigee"` s'il a choisi une autre espèce) | même format que ci-dessus + `nb_photos`, `confirmee_par_utilisateur`, `photos` (chaque photo telle que comptée), ou `None` si aucune photo sûre | Une espèce corrigée par l'utilisateur reçoit une confiance **fixe de 0,65** (`CONFIANCE_ESPECE_CORRIGEE` : compte comme « moyen », jamais « élevé »). Ignore les photos de confiance « faible » ; espèce dominante = plus grande **somme** des confiances ; score = moyenne des confiances de cette espèce. | `post_diagnostic_fusion` si `especes_observees` est fourni (champ rempli par le front) |
| Drone/IA — zonage | `agents/drone_ia_agent.py :: traiter_batch_images` | images + coordonnées GPS + espèces manuelles éventuelles | `{zones_creees, images_ignorees, zones:[{zone_id, numero_zone, espece_dominante, texture_indiquee, nb_points, point_mesure_lat/lon}]}` | Classification par image puis **DBSCAN** (eps = 0,0005° ≈ 55 m, min_samples = 1) ; une `ZoneHomogene` créée par groupe, avec l'espèce majoritaire. | `POST /api/parcelles/{id}/drone/images` (tâche de fond) |
| Fusion | `agents/fusion_agent.py :: fusionner_diagnostics` | `{drone_ia, pedologique, soilgrids, capteur}` (chaque valeur = résultat d'agent ou `None`) | `{texture_finale, niveau_confiance_final, regle_appliquee, divergences:[{propriete, valeurs_par_source, source_retenue, distance, niveau_desaccord, raison, recommandation}], recommandation, ph:{ph_final, source, ph_soilgrids, ph_capteur, ecart, niveau_desaccord}, sources_utilisees, contexte_secondaire}` | Voir §4.4. Arbitre la **texture** et le **pH**. | `post_diagnostic_fusion` |

Table espèce → texture (`agents/drone_ia_agent.py :: TABLE_ESPECE_TEXTURE`) :

| Espèce | Texture indiquée | Classe comparée par la fusion |
|---|---|---|
| Guiera senegalensis (Nguer) | sableux | sableux |
| Piliostigma reticulatum (Nguiguiss) | sablo-limoneux | sablo-limoneux |
| Acacia senegal (Verek) / Acacia seyal (Surur) | sableux_sale | sableux |
| Faidherbia albida (Kad) | limoneux_fertile | limoneux |
| Anogeissus leiocarpus (Guedjane) | limoneux | limoneux |
| Balanites aegyptiaca (Soump) | aucune | — |
| Acacia tortilis | aucune | — |

(Les noms wolof viennent du glossaire du prompt AgriBot, `services/agribot_prompt.py :: REGLES`.)

#### Agents ITK

| Agent | Fichier / fonction | Entrées | Sorties (structure exacte) | Règles appliquées | Appelé par |
|---|---|---|---|---|---|
| Culture | `agents/culture_agent.py :: recommander_cultures` | `texture_finale`, `saison`, `ph` (+ `donnees_climatiques` accepté mais **ignoré**) | liste triée `[{culture, nom, score_compatibilite, details_score:{texture, ph, saison}, donnees_manquantes}]` | score = 0,5 × texture + 0,3 × pH + 0,2 × saison (§4.5) | `routers/itk.py :: post_itk` |
| Fertilisation | `agents/fertilisation_agent.py :: calculer_fertilisation` | code culture, `npk_disponible` (format du capteur) | qualitative : `{source, culture, type_recommandation:"qualitative", mention, besoin_indicatif_kg_ha, niveau_confiance:"faible"}` ; quantitative : `{…, type_recommandation:"quantitative", deficits_kg_ha:{azote:{besoin_kg_ha, disponibilite_estimee_kg_ha, deficit_kg_ha}, …}, niveau_confiance:"moyen"}` | **Règle de prudence N-P-K codée** : si une seule valeur N, P ou K est absente ou `indicatif_non_valide` → pas de dose, mention exacte « recommandation quantitative non validée — analyse complémentaire recommandée ». Comme le capteur marque toujours ce drapeau, la branche quantitative n'est **jamais atteinte en pratique**. | `post_itk` |
| Irrigation | `agents/irrigation_agent.py :: calculer_besoin_irrigation` (async) + `_calculer_bilan_hydrique` (pure) | `lat`, `lon`, `kc` (= `kc_mid` de la culture), `texture_finale`, `surface_m2`, `efficience` (0,9 par défaut), profondeur racinaire 0,20 m | `{et0_mm, kc, etc_mm, pluie_brute_mm, pluie_efficace_mm, reserve_utile_mm, besoin_net_mm, besoin_brut_mm, volume_net_l, volume_brut_l, efficience, source, texture_utilisee, profondeur_racinaire_m, niveau_confiance}` | Formules §4.5 ; confiance moyen si texture connue, sinon faible. Échec Open-Meteo → `OpenMeteoError`, l'ITK continue sans irrigation. | `post_itk` |
| Semis | `agents/semis_agent.py :: calculer_semis` | code culture, `surface_m2` | `{source, culture, surface_m2, densite_recommandee_ha, n_plants, pmg_g, taux_germination, quantite_semences_kg, niveau_confiance:"moyen"}` | Formules §4.5 | `post_itk` |
| Validation | `agents/validation_agent.py :: valider_itk` | sorties des 4 agents + surface + texture | `{source:"validation", statut:"coherent"|"incoherences_detectees", verifications_effectuees:[5 libellés], incoherences:[{type, detail}]}` | 5 contrôles : score culture ≥ 0,4 ; cohérence de la mention de prudence ; texture d'irrigation = texture du diagnostic et besoin net ≤ 15 mm/jour ; surface du semis = surface demandée et n_plants > 0 ; même culture dans tous les agents. Si l'irrigation a échoué, statut `"incomplet"` (construit dans `post_itk`, pas par l'agent). | `post_itk` |

### 4.3 Communication entre agents

| Aspect | Mécanisme réel |
|---|---|
| Nature des agents | Fonctions Python ; pas de classe d'agent, pas de messages, pas de file, pas de framework multi-agents |
| Orchestrateur | Les routeurs FastAPI : `routers/diagnostic.py :: post_diagnostic_fusion` (diagnostic) et `routers/itk.py :: post_itk` (ITK) |
| Format échangé | Dictionnaires Python « harmonisés » : chaque agent de diagnostic renvoie au minimum `source`, une clé `texture` et `niveau_confiance` |
| Ordre (diagnostic) | SoilGrids → Pédologique (si fourni) → Capteur (si fourni) → Drone/IA (si `especes_observees`) → Fusion |
| Ordre (ITK) | Culture → Fertilisation → Irrigation → Semis → Validation ; puis construction de la traçabilité (`_construire_tracabilite`) et des vidéos (`services/itk_videos.py`) |
| Tolérance aux pannes | SoilGrids indisponible → la fusion continue sans lui (erreur listée dans `erreurs`) ; Open-Meteo indisponible → ITK sans irrigation, validation « incomplet » |
| Lien diagnostic → ITK | Fait par le **front** (voir §4.1). La base garde le lien `itk.diagnostic_id` uniquement pour un compte connecté |
| Persistance | Optionnelle : seulement si `zone_id` (fusion) ou `zone_id` + `diagnostic_id` (ITK) sont fournis ; sans eux, aucune écriture |

### 4.4 Agent de fusion — algorithme réel

Fichier : `backend/app/agents/fusion_agent.py :: fusionner_diagnostics` (réécrit le 2026-10-10, commit `cd88624`, pour suivre la section 5.5 de la méthodologie). Il y a **deux hiérarchies distinctes**, selon la propriété arbitrée :

| Propriété | Hiérarchie codée |
|---|---|
| Texture / structure | Test pédologique **et** végétation indicatrice au **même niveau** (ils se co-valident) **>** SoilGrids. Le capteur ne mesure pas la texture et n'y participe jamais. |
| pH / fertilité | SoilGrids **>** capteur 8-en-1 (le pH du capteur reste affiché et comparé, mais SoilGrids est retenu quand il existe). |

**Comparer des textures.** Chaque source est ramenée à une classe (sableux, sablo-limoneux, limoneux, sablo-argileux, argileux) et à un point (sable %, argile %) :
- SoilGrids : classe calculée depuis ses pourcentages réels (argile ≥ 35 → argileux ; argile ≥ 20 et sable ≥ 45 → sablo-argileux ; sable ≥ 65 → sableux ; limon ≥ 40 → limoneux ; sinon sablo-limoneux), point = ses pourcentages réels.
- Test pédologique et végétation : classe de la source, point = centre de cette classe dans le triangle textural (`TEXTURE_CENTROIDES` : sableux (86, 5), sablo-limoneux (68, 10), limoneux (40, 18), sablo-argileux (60, 27), argileux (20, 60)) **[À VALIDER AGRONOME, indiqué dans le code]**. La texture d'une espèce végétale porte parfois un qualificatif (`sableux_sale`) : seul le premier mot est comparé.
- **Distance** = distance euclidienne entre deux points, en points de pourcentage. Niveau de désaccord : **< 20 faible** (classes voisines), **20 à 40 modéré**, **> 40 fort** **[À VALIDER AGRONOME]**.

**Cas traités pour la texture** (`_arbitrer_texture`) :

| Situation | Texture retenue | Confiance finale |
|---|---|---|
| Test pédologique **et** végétation d'accord | La classe commune | **eleve** (seul cas où « élevé » est possible). Si SoilGrids diffère, la divergence est tracée mais les deux sources de terrain l'emportent |
| Les deux sources de terrain divergent, **avec** SoilGrids | La source de terrain dont le point est le plus proche de SoilGrids (SoilGrids sert d'arbitre) | Désaccord faible → au plus « moyen » ; modéré **et** SoilGrids confirme la source retenue → au plus « moyen » ; sinon (fort, ou modéré non confirmé) → **faible** + recommandation de nouvelle mesure |
| Les deux sources de terrain divergent, **sans** SoilGrids | La source de terrain la plus confiante (égalité : le test pédologique, observation par manipulation directe) | Mêmes règles, sans confirmation possible |
| **Une seule** source de terrain, sans SoilGrids | Cette source | Sa confiance, au plus « moyen » |
| Une seule source de terrain, **SoilGrids d'accord** | La classe commune | Sa confiance **+ 1 cran, plafonnée à « moyen »** (pas de co-validation) |
| Une seule source de terrain, **SoilGrids en désaccord** | La source de terrain | Fort → **faible** + recommandation ; sinon sa confiance, au plus « moyen » |
| **SoilGrids seul** | SoilGrids | Sa confiance, au plus « moyen » (estimation à maille de 250 m) |
| Aucune source de texture | `None` | **faible** + recommandation (test pédologique ou photos) |

**pH** (`_arbitrer_ph`) : `ph_final` = pH de SoilGrids s'il existe, sinon pH du capteur. Si les deux existent, l'écart en valeur absolue donne le niveau : **< 0,5 faible, < 1 modéré, ≥ 1 fort** **[À VALIDER AGRONOME]** ; un désaccord modéré ou fort est tracé dans `divergences`, un désaccord fort ajoute la recommandation de réétalonner le capteur avec des solutions tampons.

**Recommandations de nouvelle mesure** (texte fixe par source : refaire le test de la boulette et la sédimentation sur 2 ou 3 points ; prendre 2 ou 3 photos de plus de la végétation dominante ; confirmer SoilGrids par un test de sédimentation ou une analyse en laboratoire). Elles sont concaténées dans `recommandation`.

Principes conservés : le désaccord est **toujours tracé** dans `divergences` (jamais masqué, section 14) ; les agents absents (`None`) sont ignorés sans erreur ; l'humidité et la conductivité du capteur sont seulement recopiées dans `contexte_secondaire`, « indicatif seulement ».

Autres sorties liées :
- Le front affiche l'écran « désaccord » (`small-anomaly`) seulement s'il y a une recommandation ou un désaccord modéré ou fort : un désaccord faible n'alarme pas (`pages/SoilAnalysisFlow.tsx :: lancerDiagnostic`).
- En base (`routers/diagnostic.py`), les % de texture enregistrés sont **ceux de SoilGrids**, le pH enregistré est **`fusion.ph.ph_final`** (SoilGrids d'abord), et toutes les sorties brutes des agents sont gardées dans `diagnostics.sources_json` (avec `etape: "fusion"` ; pour une photo, la liste `photos` telle que comptée).
- La fusion **complète** le diagnostic initial créé à l'ouverture de l'analyse (`diagnostic_id`) au lieu d'en insérer un second ; une valeur absente de la fusion n'écrase pas celle déjà enregistrée.

### 4.5 Agents ITK — formules codées

| Agent | Formule | Constantes | Fichier / fonction |
|---|---|---|---|
| Culture | `score = 0,5 × s_texture + 0,3 × s_pH + 0,2 × s_saison` | s_texture : 1 (compatible), 0,5 (tolérée ou texture inconnue), 0 sinon. s_pH : 1 dans [ph_min, ph_max], baisse linéaire jusqu'à 0 à 1 unité d'écart, 0,5 si pH inconnu. s_saison : 1 si saison favorable, sinon 0,2. Culture retenue = meilleur score (ou celle imposée par `culture`) | `agents/culture_agent.py :: recommander_cultures` |
| Fertilisation (branche quantitative, inatteignable aujourd'hui) | `disponibilite_kg_ha = mg/kg × 0,20 m × 1400 kg/m³ × 0,01` ; `deficit = max(besoin_culture − disponibilite, 0)` | `DENSITE_APPARENTE_KG_M3 = 1400`, `PROFONDEUR_RACINAIRE_M = 0.20` | `agents/fertilisation_agent.py :: calculer_fertilisation`, `_mg_kg_vers_kg_ha` |
| Irrigation | `ETc = ET0 × Kc` ; `pluie_efficace = pluie × 0,7` ; `besoin_net = max(ETc − pluie_efficace − réserve_utile, 0)` ; `besoin_brut = besoin_net / efficience` ; `volume_net_l = besoin_net_mm × surface_m2` ; `volume_brut_l = besoin_brut_mm × surface_m2` (1 mm sur 1 m² = 1 L) | ET0 et pluie = **valeurs du jour fournies par Open-Meteo** (`et0_fao_evapotranspiration`, qui applique FAO-56 Penman-Monteith ; non recalculé par AgriScan+). `FACTEUR_EFFICACITE_PLUIE = 0.7`, `EFFICIENCE_DEFAUT = 0.9` (goutte-à-goutte). Kc = `kc_mid` de la culture. Réserve utile = mm par 10 cm × (profondeur 0,20 m → ×2) : sableux 7, sablo-limoneux 11, limoneux 16, sablo-argileux 18, argileux 20, inconnu 11 | `agents/irrigation_agent.py :: _calculer_bilan_hydrique`, `_calculer_reserve_utile_mm`, `calculer_besoin_irrigation` |
| Semis | `n_plants = densite_ha × surface_m2 / 10 000` ; `quantite_kg = n_plants × PMG_g / (1000 × taux_germination) / 1000` | Valeurs par culture dans `cultures_reference.py` | `agents/semis_agent.py :: calculer_semis` |
| Validation | Seuils : score ≥ 0,4 ; besoin net ≤ 15 mm/jour | `SEUIL_SCORE_COMPATIBILITE_MIN`, `SEUIL_BESOIN_NET_MM_MAX` | `agents/validation_agent.py` |

Référentiel des cultures (`agents/cultures_reference.py :: CULTURES`, signalé dans le code comme « à valider par un agronome ») :

| Culture | Textures compatibles / tolérées | pH | Kc ini/mi/fin | Densité/ha | PMG (g) | Germination | Besoins N/P/K (kg/ha) | Saisons |
|---|---|---|---|---|---|---|---|---|
| arachide | sableux, sablo-limoneux / sablo-argileux | 5,5–7,0 | 0,4/1,15/0,6 | 166 667 | 400 | 0,85 | 15/45/20 | hivernage |
| mil | sableux / sablo-limoneux | 5,0–7,5 | 0,3/1,0/0,3 | 31 250 | 8 | 0,80 | 30/15/15 | hivernage |
| sorgho | sablo-limoneux, limoneux / sableux, sablo-argileux | 5,5–7,5 | 0,3/1,05/0,55 | 62 500 | 27 | 0,80 | 40/20/20 | hivernage |
| niébé | sableux, sablo-limoneux / — | 5,5–7,0 | 0,4/1,05/0,6 | 125 000 | 150 | 0,85 | 10/30/20 | hivernage, contre-saison |
| maïs | limoneux, sablo-limoneux / sablo-argileux | 5,5–7,5 | 0,3/1,2/0,35 | 50 000 | 300 | 0,85 | 80/40/40 | hivernage |

Note : le texte « argileux » n'est compatible ni toléré pour aucune culture, donc une texture argileuse donne un score texture de 0 partout.

Traçabilité : `routers/itk.py :: _construire_tracabilite` produit une ligne par élément (culture, mention ou déficits NPK, 6 valeurs d'irrigation, 2 valeurs de semis, statut de validation), avec `source`, `agent_responsable`, `regle_appliquee`, `niveau_confiance`. `_lignes_diagnostic` y ajoute en tête deux lignes issues de la fusion (texture finale avec la règle appliquée, le niveau de désaccord et la recommandation éventuelle ; pH retenu avec sa source et l'écart avec le capteur) lorsque le front envoie `fusion_diagnostic`. Elle est persistée dans `tracabilite_itk` seulement si l'ITK est enregistré.

### 4.6 Ce qui alimente réellement chaque agent depuis l'interface

| Source / agent | Saisie dans l'UI | Arrive au backend ? | Détail |
|---|---|---|---|
| SoilGrids | Position GPS du téléphone (repli sur des coordonnées par défaut si refus, `COORDS_REPLI`, avec avertissement) | ✅ Oui | Deux fois : à l'ouverture (`/api/analyse/initialiser`) puis dans la fusion |
| Végétation indicatrice (petite surface) | Étape `small-photos` (facultative) : bouton « Prendre une photo » (`capture="environment"` : caméra arrière sur téléphone, sélecteur de fichiers sur ordinateur) | ✅ Oui | `POST /api/ia/espece` par photo, puis **confirmation** de l'espèce par l'utilisateur (3 propositions + « Aucune de ces espèces »). Envoyée dans `especes_observees` avec `source: "ia"` (1re proposition confirmée, probabilité du modèle) ou `"corrigee"` (autre espèce choisie, ou modèle indisponible : confiance fixe 0,65). Les photos non confirmées ou écartées ne sont pas envoyées |
| Végétation indicatrice (grande surface) | Étape `large-manual-flight` : import de plusieurs photos | ✅ Oui | Même composant de confirmation, même envoi |
| Test pédologique | Étape `small-pedologie` : texture + 4 tests optionnels, avec tutoriels | ✅ Oui | Texture laissée vide → test non envoyé ; champs vides envoyés comme `undefined`, jamais 0 |
| Capteur 8-en-1 | Étape `small-sensor` : saisie manuelle | ✅ Partiel | Seuls pH, humidité, N, P, K, conductivité sont envoyés ; température et luminosité jamais. **Les champs sont préremplis de valeurs fictives (pH 6,2, humidité 45, N 40, P 20, K 30, conductivité 0,8)** : si l'utilisateur ne les modifie pas, elles partent comme de vraies mesures |
| Surface de la parcelle | Champ de saisie (défaut 500 m²), ou calculée à partir des 4 coins GPS (grande surface automatique, formule du lacet sur projection locale) | ✅ | Utilisée par l'irrigation et les semis |
| Zonage DBSCAN | — | ❌ Non | `POST /api/parcelles/{id}/drone/images` n'est appelé par aucune page : toujours une seule zone |
| Culture / saison | Aucun choix | ✅ Valeur fixe | `saison: 'hivernage'` codé en dur ; culture choisie automatiquement |
| pH pour l'ITK | — | ✅ | `fusion.ph.ph_final` (SoilGrids prioritaire) ; le résumé complet de la fusion est aussi envoyé pour la traçabilité |
| NPK pour l'ITK | — | ✅ | `capteur.npk_indicatif` (toujours non validé → fertilisation qualitative) |

Conséquence : depuis l'interface, la fusion peut maintenant comparer **jusqu'à trois sources de texture** (test pédologique, végétation, SoilGrids) et la co-validation du terrain est exercée.

---

## 5. MODÈLE IA (végétation indicatrice)

| Élément | Valeur | Source |
|---|---|---|
| Architecture | BioCLIP (`hf-hub:imageomics/bioclip`, encodeur d'image **ViT-B/16 gelé**) + **régression logistique** scikit-learn (C = 3) sur les caractéristiques normalisées L2 | `backend/modeles_ia/bioclip/resume.json`, `services/drone_inference_service.py :: _predire_bioclip` |
| Principe | Apprentissage par transfert de type « linear probe » : BioCLIP n'est pas réentraîné, seule la tête l'est | idem |
| Classes (8) | Acacia_senegal, Acacia_seyal, Acacia_tortilis, Anogeissus_leiocarpus, Balanites_aegyptiaca, Faidherbia_albida, Guiera_senegalensis, Piliostigma_reticulatum | `modeles_ia/bioclip/classes.json` |
| Données | 1069 images : 855 entraînement / 107 validation / 107 test (≈ 12 à 15 images de test par classe) | `resume.json`, `classification_report.txt` |
| Précision (test) | **89,7 %** | `resume.json :: linear_probe_accuracy` |
| Top-3 (test) | **99,1 %** | `resume.json :: linear_probe_top3_accuracy` |
| F1 macro (test) | **0,898** | `resume.json`, `classification_report.txt` |
| Validation croisée (5 plis) | **88,7 % ± 1,45** (F1 macro 0,886 ± 0,015) | `cross_validation.json` |
| Zero-shot (BioCLIP sans tête) | 35,5 % | `resume.json :: zero_shot_accuracy` |
| Classe la plus faible | Acacia senegal (rappel 0,643) ; meilleures : Balanites (1,0), Acacia seyal, Faidherbia | `classification_report.txt` |
| Matrice de confusion | **Absente du dépôt** | — |
| Temps d'extraction des caractéristiques à l'entraînement | 3,7 min | `resume.json` |
| Temps d'inférence | ~0,5 s sur CPU, plusieurs secondes au 1er appel (chargement) — **chiffre tiré d'un commentaire, non mesuré ici** [À CONFIRMER] | `routers/ia.py` (commentaire) |
| Fichiers de poids | `backend/modeles_ia/bioclip/bioclip_classifier.joblib` (≈ 33 Ko, tête seulement) ; les poids BioCLIP sont téléchargés depuis Hugging Face au premier appel | `drone_inference_service.py :: _charger_bioclip` |
| Notebook d'entraînement et dataset | **Absents du dépôt** [À CONFIRMER : emplacement et origine des images] | — |
| Routes qui l'utilisent | `POST /api/ia/espece` (utilisée par le front, une photo à la fois) ; `POST /api/parcelles/{id}/drone/images` (non utilisée par le front) | `routers/ia.py`, `routers/drone.py` |
| Comportement en cas de problème | Pas de tête → `HF_MODEL_ID` éventuel ; sinon ou en cas d'erreur → `{"statut": "modele_non_disponible"}` et l'UI propose une sélection manuelle parmi les 8 espèces | `drone_inference_service.py :: predict_espece`, `routers/ia.py :: classer_espece` |
| Seuils de confiance | ≥ 0,85 élevé, ≥ 0,65 moyen, sinon faible (aucune texture déduite) | `drone_ia_agent.py :: _niveau_confiance` |
| Limites de taille | Image ≤ 10 Mo, type `image/*` | `routers/ia.py` |

Autre modèle encore présent : modèle **Teachable Machine** (`public/my_model/`, 5 classes : sableux, sablo-limoneux, limoneux, « milieu non sol », argileux) utilisé uniquement par l'ancienne page `/analyse-sol`, qui n'est plus dans le menu.

---

## 6. AGRIBOT

### 6.1 Chaîne complète (`backend/app/routers/agribot.py :: post_repondre`)

| Étape | Ce qui se passe | Fichier / fonction |
|---|---|---|
| 1. Intention | Mots-clés uniquement : `hors_sujet`, `parcelle`, `savoir_local`, sinon `agronomie`. Certains mots (semis, densité, texture, le pH…) ne comptent comme « parcelle » que si un contexte de parcelle existe | `services/agribot_intent.py :: detecter_intention` |
| 2. Hors-sujet | Réponse fixe, aucun appel LLM | `MESSAGE_HORS_SUJET` |
| 3. Données de parcelle | Si `resume_session` (texte envoyé par le front pour le diagnostic de la session) → analysé ; sinon si `user_id` → dernier diagnostic + dernier ITK lus en base (`parcelles → zones → diagnostics → itk`). Le bloc `[DONNÉES_PARCELLE]` n'est injecté que pour l'intention `parcelle` | `services/agribot_contexte.py :: recuperer_contexte_parcelle`, `analyser_texte_parcelle` |
| 4. RAG | Embedding de la question (mistral-embed) puis recherche dans `references_institutionnelles` ; dans `savoirs_endogenes` seulement si intention `savoir_local` | `services/rag.py` |
| 5. Mode « conseil général » | S'il n'y a aucun contexte : un appel LLM court vérifie que la question est agricole ; si oui, AgriBot répond avec ses connaissances générales, préfixe obligatoire « Conseil agronomique général (non vérifié dans les sources AgriScan+) : » | `_est_hors_sujet_llm`, `services/agribot_prompt.py :: PREFIXE_CONSEIL_GENERAL` |
| 6. Mémoire | Utilisateur connecté : conversation créée ou rechargée (10 derniers messages), appartenance vérifiée côté serveur | `services/agribot_conversation.py :: charger_ou_creer_conversation` |
| 7. Génération | `ministral-8b-latest`, `frequency_penalty = 0.4` | `services/mistral_chat.py :: generer_reponse_chat` |
| 8. Garde-fous | Voir §6.4 | `services/agribot_postcontrole.py` |
| 9. Fiabilité affichée | `elevee` si données de parcelle (plafonnée par la confiance du diagnostic) ; `moyenne` si sources RAG ; `faible` en conseil général ou si un garde-fou s'est déclenché | `post_repondre` |
| 10. Cartes variétés | Si la question parle de « variété » (français) : cartes construites depuis les fiches du catalogue ISRA récupérées, jamais depuis le texte du modèle | `services/agribot_cartes.py :: extraire_cartes_varietes` |
| 11. Vidéos | Jusqu'à 2 vidéos Access Agriculture choisies par mots-clés français et wolof | `services/agribot_videos.py :: rechercher_videos_pertinentes` |
| 12. Persistance | Question et réponse dans `messages_agribot` (avec sources, cartes, vidéos, fiabilité) pour un utilisateur connecté | `post_repondre` |

Sortie : `{reponse, sources:[{source, niveau}], intention, fiabilite, videos, cartes, conversation_id}`.

### 6.2 Prompt (`services/agribot_prompt.py :: construire_prompt_systeme`)

Prompt système = `REGLES` + « Réponds en FRANÇAIS/WOLOF » + `CONTEXTE` (blocs étiquetés). Contenu des règles :
- 4 niveaux de provenance à annoncer : `[DONNÉES_PARCELLE]` (« D'après l'analyse de votre parcelle… », jamais recalculé), `[SCIENTIFIQUE]` (« Selon [organisme]… »), `[SAVOIR_LOCAL]` (avec nombre de votes), conseil général.
- Règles absolues : aucun calcul ni conversion d'unité ; jamais de dose d'engrais/pesticide ni de rendement chiffré hors données de parcelle ; jamais de « savoir local » sans bloc `[SAVOIR_LOCAL]` ; présenter science et savoir local sans trancher ; règle N-P-K stricte ; prudence sur les produits phytosanitaires.
- Règles de diagnostic des maladies (ne pas nommer un pathogène sans certitude, poser une seule question pour départager).
- Corrections ciblées : bruche de l'arachide (Caryedon serratus), ne jamais inventer un code de variété, sources hors Sénégal à titre indicatif seulement, hivernage = juin à août.
- Glossaire wolof des espèces indicatrices ; format texte brut, 3 à 6 phrases.

### 6.3 RAG

| Élément | Valeur | Fichier |
|---|---|---|
| Découpage (documents généraux) | Paragraphes regroupés jusqu'à ~**1500 caractères**, chevauchement de **200** ; repli par phrases si le texte n'a pas de paragraphes | `scripts/ingest_references.py :: decouper_en_chunks`, `scripts/ingest_corpus_agribot.py` |
| Découpage spécifique | 1 fiche maladie = 1 fragment (12 fiches tomate) ; 1 fiche variétale = 1 fragment (catalogue ISRA) | `scripts/ingest_fiche_maladies.py`, `scripts/nettoyer_catalogue_varietal.py` |
| Embeddings | `mistral-embed`, 1024 dimensions ; 3 essais réseau + 5 essais en cas de quota (429) | `services/embeddings.py :: generer_embedding` |
| Recherche | Distance cosinus pgvector (`<=>`), index HNSW (migration 013) | `services/rag.py` |
| Nombre de passages | k = **5** (`TOP_K_DEFAUT`) ; pour les références : 20 candidats lus puis **2 fragments maximum par document** | `services/rag.py :: rechercher_references_pertinentes` |
| Seuil de pertinence | Similarité ≥ **0,78** (`SEUIL_SIMILARITE`) (l'ancien seuil secondaire de 0,85 a été retiré) | `services/rag.py` |
| Corpus en base | 2422 fragments, 40 documents (FAO, ISRA, DAPSA, IFDC, CIRAD, ICRISAT, RECA Niger, cours USSEIN, catalogue variétal, fiches maladies tomate…) ; colonne `zone` pour signaler les documents hors Sénégal | comptage base ; `backend/data/AgriBot_Corpus/catalogue_corpus.csv` |
| Savoirs endogènes | Embedding calculé à l'enregistrement d'un savoir ; **table vide** aujourd'hui | `routers/savoirs.py :: create_savoir` |

### 6.4 Garde-fous déterministes (en plus du prompt)

| Garde-fou | Condition | Action | Fonction |
|---|---|---|---|
| Répétition / boucle | Même mot répété ≥ 3 fois ou n-grammes répétés | 1 nouvel essai, sinon message de repli | `contient_repetition_suspecte` |
| Chiffres inventés | Nombres de la réponse absents du contexte (hors mode conseil général) | 1 régénération, puis suppression des phrases suspectes | `verifier_chiffres`, `retirer_phrases_suspectes` |
| Dose chiffrée | Motif « nombre + kg/g/t » près de mots de fertilisation, si fertilisation non validée **ou** mode conseil général | Réponse entière remplacée par un refus expliqué | `contient_dose_chiffree` |
| Rendement chiffré | En mode conseil général | Réponse remplacée | `contient_rendement_chiffre` |
| Savoir local inventé | Aucune source `[SAVOIR_LOCAL]` mais la réponse cite « les anciens », « la tradition »… | Réponse remplacée | `contient_attribution_savoir_local` |
| Préfixe conseil général | Ajouté s'il manque ; retiré s'il apparaît alors qu'une vraie source est citée | Correction du texte | `post_repondre` |
| Date de semis pluvial incohérente | Phrase de semis pluvial hors mai-septembre | Phrase retirée + renvoi vers l'ITK/ISRA | `retirer_semis_pluvial_incoherent` |
| Markdown | `**`, `#`, puces | Retirés | `nettoyer_markdown` |

### 6.5 Langues

| Langue | Ce qui est géré |
|---|---|
| Français | Complet, y compris la voix : dictée (`SpeechRecognition`) et lecture à voix haute (`speechSynthesis`) du navigateur, affichées seulement en français et si le navigateur les supporte (`pages/AIChatPage.tsx`) |
| Wolof | Choix explicite de la langue dans l'interface → `langue: "wo"` ; le LLM est prié de répondre en wolof ; messages fixes traduits ; vidéos wolof ; mots-clés wolof pour les vidéos. **Pas de voix, pas de cartes variétés, qualité de génération limitée** (garde-fou anti-boucle ajouté pour ce cas) |

Autre route LLM : `POST /api/agribot/chat`, proxy générique (sans RAG ni garde-fous) utilisé par la page Savoirs (« Demander à AgriBot ») et par la page Académie (génération de cours au format JSON).

---

## 7. BASE DE DONNÉES (Supabase Postgres)

Création : `supabase/schema.sql` puis les migrations `002` à `013`, exécutées **à la main dans l'éditeur SQL de Supabase** (aucun outil de migration automatique ; pas de fichier `001`).

| Table | Colonnes clés | Rôle | Relations | Lignes (2026-10-10) |
|---|---|---|---|---|
| `parcelles` | id, user_id, nom, lat, lon, surface_m2, created_at | Une parcelle (un seul point GPS, pas de polygone) | user_id → `auth.users` | 0 |
| `zones_homogenes` | id, parcelle_id, numero_zone, point_mesure_lat/lon, classe_vegetation | Zone de la parcelle (1 seule en pratique) | parcelle_id → parcelles | 0 |
| `diagnostics` | id, zone_id, texture_argile/sable/limon, ph, azote, phosphore, potassium, conductivite_electrique, npk_indicatif_non_valide, sources_json (JSONB), niveau_confiance | Résultat de la fusion + sorties brutes des agents | zone_id → zones_homogenes | 0 |
| `itk` | id, zone_id, diagnostic_id, culture_recommandee, fertilisation_json, irrigation_json, densite_semis_json, niveau_confiance | ITK généré | → zones_homogenes, → diagnostics | 0 |
| `tracabilite_itk` | id, itk_id, champ, valeur, source, agent_responsable, regle_appliquee, niveau_confiance | Justification ligne par ligne de l'ITK | itk_id → itk | 0 |
| `savoirs_endogenes` | id, user_id, culture, zone_geo, saison, probleme, pratique, resultat, statut_validation (« non_valide » par défaut), embedding vector(1024), photo/audio/video_url | Savoirs locaux | user_id → auth.users | 0 |
| `savoirs_votes` | id, savoir_id, user_id, valeur (−1 ou 1) | Validation communautaire (un vote par personne et par savoir) | → savoirs_endogenes | 0 |
| vue `savoirs_avec_score` | savoirs + score = somme des votes | Lecture du score | — | — |
| `references_institutionnelles` | id, document_source, document_titre, document_url, organisme, zone, chunk_index, contenu, embedding vector(1024) | Corpus RAG | — | 2422 |
| `conversations` | id, user_id, titre, created_at, updated_at | Discussions AgriBot | — | 0 |
| `messages_agribot` | id, user_id, conversation_id, role, contenu, intention, sources (JSONB), videos (JSONB), fiabilite | Messages AgriBot | conversation_id → conversations | 0 |
| `ressources_video` | id, titre, titre_fr, theme, cultures[], langue, url, url_fr, source, licence | Catalogue vidéo Access Agriculture | — | 91 |

```mermaid
erDiagram
  AUTH_USERS ||--o{ PARCELLES : possede
  PARCELLES ||--o{ ZONES_HOMOGENES : contient
  ZONES_HOMOGENES ||--o{ DIAGNOSTICS : a
  ZONES_HOMOGENES ||--o{ ITK : a
  DIAGNOSTICS ||--o{ ITK : fonde
  ITK ||--o{ TRACABILITE_ITK : justifie
  AUTH_USERS ||--o{ SAVOIRS_ENDOGENES : propose
  SAVOIRS_ENDOGENES ||--o{ SAVOIRS_VOTES : recoit
  AUTH_USERS ||--o{ SAVOIRS_VOTES : vote
  CONVERSATIONS ||--o{ MESSAGES_AGRIBOT : contient
  REFERENCES_INSTITUTIONNELLES {
    text document_source
    text contenu
    vector embedding
  }
  RESSOURCES_VIDEO {
    text titre
    text theme
    text langue
  }
```

| Élément | Détail | Fichier |
|---|---|---|
| Extension | `vector` (pgvector) | `migrations/002_rag.sql` |
| Index vectoriels | HNSW cosinus sur `references_institutionnelles.embedding` et `savoirs_endogenes.embedding` (les anciens index ivfflat ont été supprimés) | `migrations/013_hnsw_indexes.sql`, `010_drop_ivfflat_indexes.sql` |
| Autres index | tracabilite_itk(itk_id) ; messages_agribot(user_id, created_at) et (conversation_id, created_at) ; conversations(user_id, updated_at) | migrations 005, 007, 011 |
| RLS | Parcelles, zones, diagnostics, itk, traçabilité : chacun ne voit que ses données (`auth.uid() = user_id`, via jointure) ; savoirs et votes : lecture par tout utilisateur authentifié, écriture par l'auteur ; références et vidéos : lecture par les authentifiés ; conversations et messages : propriétaire seulement ; Storage `savoirs-endogenes-media` : lecture publique, dépôt par les authentifiés | `schema.sql`, migrations 002, 005-008, 011 |
| Limite importante | Le backend se connecte **directement à Postgres** (`DATABASE_URL`) : la RLS ne s'applique pas à ses requêtes. Elle ne protège que les accès directs via l'API Supabase | `backend/app/database.py` |

---

## 8. API (FastAPI, `backend/app/main.py`)

Aucune route ne vérifie de jeton : quand un `user_id` est nécessaire, il est **envoyé tel quel** par le front (paramètre ou corps). Colonne « Auth » = ce qui est réellement contrôlé.

| Méthode | Route | Rôle | Entrée | Sortie | Agents / services | Auth | Utilisée par le front ? |
|---|---|---|---|---|---|---|---|
| GET | `/health` | Santé | — | `{status:"ok"}` | — | Aucune | Docker |
| POST | `/api/analyse/initialiser` | SoilGrids à l'ouverture ; crée parcelle + zone + diagnostic initial si compte | `{lat, lon, user_id?, surface_m2?}` | `{soilgrids, erreurs, enregistre, parcelle_id, zone_id, diagnostic_id}` | SoilGrids | user_id non vérifié | ✅ |
| GET | `/api/diagnostic/soilgrids` | SoilGrids seul | `lat, lon` | résultat SoilGrids | SoilGrids | Aucune | ❌ |
| POST | `/api/diagnostic/fusion` | Diagnostic multi-sources | `FusionDiagnosticRequest` (lat, lon, test_pedologique?, mesures_capteur?, especes_observees?, zone_id?, diagnostic_id?) | `{drone_ia, soilgrids, pedologique, capteur, fusion, erreurs, diagnostic_id}` | SoilGrids, Pédologique, Capteur, Drone/IA, Fusion | Aucune | ✅ |
| POST | `/api/diagnostic/capteur` | Agent Capteur seul | 8 mesures | résultat Capteur | Capteur | Aucune | ❌ |
| POST | `/api/itk` | Génère l'ITK | `ITKRequest` (lat, lon, surface_m2, saison, texture_finale, ph, niveau_confiance_diagnostic, npk_disponible, efficience, culture?, langue, zone_id?, diagnostic_id?) | `{diagnostic_utilise, cultures_classees, culture_choisie, fertilisation, irrigation, semis, validation, tracabilite, erreurs, itk_id, videos}` | Culture, Fertilisation, Irrigation, Semis, Validation, vidéos ITK | Aucune | ✅ |
| GET | `/api/itk/{itk_id}/tracabilite` | Relire la traçabilité | itk_id | liste de lignes | — | Aucune | ❌ |
| POST | `/api/ia/espece` | Classer une photo | fichier `image` | `{statut, espece_identifiee, niveau_confiance, alternatives:[top-3 + texture], especes_disponibles}` | Drone/IA (BioCLIP) | Aucune | ✅ |
| POST | `/api/parcelles` | Créer une parcelle | `{nom, lat, lon, surface_m2, user_id}` | parcelle | — | user_id non vérifié | ✅ (si pas déjà créée par l'initialisation) |
| GET | `/api/parcelles/{id}` | Lire une parcelle | id | parcelle | — | Aucune | ❌ |
| POST | `/api/parcelles/zones` | Créer une zone | `{parcelle_id, numero_zone, point_mesure_lat/lon}` | zone | — | Aucune | ✅ (idem) |
| POST | `/api/parcelles/{id}/drone/images` | Zonage par lot de photos (tâche de fond) | images + `coords` JSON + `especes_manuelles` JSON | `{statut:"traitement_lance", nb_images}` ou demande de sélection manuelle | Drone/IA + DBSCAN | Aucune | ❌ |
| GET | `/api/parcelles/{id}/zonage` | Lire les zones créées | id | `{zones:[…]}` | — | Aucune | ❌ |
| GET | `/api/historique/dernier-diagnostic` | Dernier diagnostic + ITK | `user_id` | `{trouve, …}` | — | user_id non vérifié | ✅ (accueil, analyse) |
| GET | `/api/historique/carte` | Parcelles, zones, derniers diagnostics/ITK | `user_id` | liste | — | user_id non vérifié | ✅ (carte) |
| POST | `/api/savoirs` | Ajouter un savoir (+ embedding) | `SavoirEndogeneCreate` | savoir | embeddings | Aucune | ✅ |
| GET | `/api/savoirs` | Lister (avec score) | — | liste | — | Aucune | ✅ |
| GET | `/api/savoirs/{id}` | Lire un savoir | id | savoir | — | Aucune | ✅ [À CONFIRMER usage exact] |
| POST | `/api/savoirs/{id}/media` | Photo/audio/vidéo vers Storage | fichiers | URLs + erreurs par champ | Storage | Aucune | ❌ |
| POST | `/api/savoirs/{id}/votes` | Voter (+1/−1, remplace le vote précédent) | `{savoir_id, user_id, valeur}` | vote | — | user_id non vérifié | ✅ |
| GET | `/api/agribot/contexte` | Voir les passages RAG d'une question | `q` | savoirs + références | RAG | Aucune | ❌ (outil de test) |
| POST | `/api/agribot/chat` | Proxy Mistral générique | `{messages, json_object}` | `{reponse}` | Mistral | Aucune | ✅ (Savoirs, Académie) |
| POST | `/api/agribot/repondre` | Réponse AgriBot complète | `{question, user_id?, langue, resume_session?, parcelle_id?, conversation_id?}` | voir §6.1 | Intention, contexte, RAG, Mistral, garde-fous, vidéos, cartes | user_id non vérifié (mais conversation et parcelle vérifiées contre lui) | ✅ |
| GET | `/api/agribot/conversations` | Lister ses discussions | `user_id` | liste | — | user_id non vérifié | ✅ |
| GET | `/api/agribot/conversations/{id}/messages` | Lire une discussion | id, `user_id` | messages | — | appartenance vérifiée | ✅ |
| DELETE | `/api/agribot/conversations/{id}` | Supprimer une discussion | id, `user_id` | `{ok}` | — | appartenance vérifiée | ✅ |

Codes d'erreur transverses (`main.py`) : base non configurée ou injoignable → 503 « DB non connectée » ; contrainte violée → 409 ; Mistral absent → 503, en panne → 502.

---

## 9. FRONT

### 9.1 Pages et routes (`App.tsx :: AnimatedRoutes`, HashRouter)

| Route | Page | Dans le menu ? | État |
|---|---|---|---|
| `/` | HomePage | ✅ | Réel (dernier diagnostic pour un compte connecté) |
| `/analyse-sol-v2` | SoilAnalysisFlow | ✅ (« Analyse Sol ») | Réel + parties simulées (voir 9.3) |
| `/chat` | AIChatPage | ✅ | Réel |
| `/carte` | InteractiveMapPage | ✅ | Réel (cercles, couleur = niveau de confiance) |
| `/savoirs` | KnowledgePage | ✅ | Réel (liste vide aujourd'hui) |
| `/savoirs-form` | SavoirsFormPage | ❌ (lien depuis Savoirs) | Réel |
| `/formations` | AdminDashboardPage (« Académie ») | ❌ (URL directe) | Tutoriels réels ; générateur de cours via `/api/agribot/chat` |
| `/auth`, `/reset-password`, `/profile` | Auth, réinitialisation, profil | — | Supabase Auth |
| `/analyse-sol` | SoilAnalysisPage (Teachable Machine) | ❌ | Ancienne version, écrit dans une table `analyses` qui n'existe dans aucun script SQL du dépôt |

Mode démo : `isDemoMode` vaut vrai tant qu'aucun compte Supabase n'est connecté (`App.tsx`). En mode démo, l'analyse marche mais rien n'est enregistré (bandeau orange « Mode test ») et AgriBot n'a pas d'historique.

### 9.2 Parcours « petite surface » (`pages/SoilAnalysisFlow.tsx`)

| Étape (`step`) | Ce que voit l'utilisateur | Réel / simulé |
|---|---|---|
| ouverture | Récupération GPS + appel `/api/analyse/initialiser` ; carte « Votre parcelle » avec les % SoilGrids, l'avertissement si la position n'est pas utilisée, et « enregistré » ou « mode test » | Réel |
| `entry` | Choix petite / grande surface ; « Mon dernier diagnostic » (`history`) pour un compte | Réel |
| `small-photos` | « Végétation indicatrice » (facultatif) : caméra ou fichier, classement par l'IA, confirmation de l'espèce | **Réel** |
| `small-sensor` | Saisie pH, humidité, N, P, K, conductivité (champs préremplis de valeurs fictives) | Saisie manuelle |
| `small-pedologie` | Texture + 4 tests optionnels, avec tutoriels (`components/LabSteps.tsx`) ; la texture peut être laissée vide | Réel |
| `small-loading` | Appels fusion puis ITK | Réel |
| `small-result` / `small-anomaly` | Texture finale, confiance par source, recommandation de nouvelle mesure éventuelle, culture, fertilisation (mention de prudence), irrigation, semis, vidéos. `small-anomaly` seulement si désaccord modéré ou fort ou recommandation | Réel |
| `small-erreur` | Message si le backend ne répond pas | Réel |
| `small-labo` | Rappel des tests de poche | Contenu statique |

### 9.3 Parcours « grande surface »

| Étape | Réel / simulé |
|---|---|
| `large-choice` (automatique / manuel) | Interface |
| `large-auto-corners` | **Réel** : 4 coins relevés avec le GPS du téléphone, surface calculée (formule du lacet) puis reportée dans le champ surface |
| `large-manual-flight` | **Réel** : import de photos → `POST /api/ia/espece` → confirmation de l'espèce → bouton vers `small-sensor` |
| puis `small-sensor` → `small-pedologie` → fusion + ITK → `small-result` | **Réel** (mêmes écrans que la petite surface) |
| `large-auto-confirmed`, `large-auto-scanning`, `large-auto-fertility` | **Simulés** (barre de progression, « 37 zones », carte de fertilité, doses fictives) ; **hors du parcours** actuel, conservés dans le code en attendant leur suppression |

La grande surface produit **un seul diagnostic pour toute la parcelle** : le découpage en plusieurs zones homogènes (méthodologie 6.2) n'est pas branché.

### 9.4 PWA et hors-ligne réel

| Élément | Réalité | Fichier |
|---|---|---|
| Installation | Manifest (nom, icônes 192/512, couleur, `standalone`) ; mise à jour automatique du service worker | `vite.config.ts :: VitePWA` |
| Cache de l'application | Fichiers js, css, html, svg, png, ico, webp précachés (limite 5 Mo par fichier) | idem |
| Cache des données | Règle « NetworkFirst » (8 s, 200 entrées, 7 jours) pour `rest.soilgrids.org`, `api.open-meteo.com`, `*.supabase.co` | idem |
| Ce qui n'est **pas** couvert | Les appels au backend AgriScan+ (`/api/...`) ne sont pas mis en cache ; or SoilGrids et Open-Meteo sont appelés **par le backend**, pas par le navigateur (et SoilGrids utilise `rest.isric.org`, pas `rest.soilgrids.org`) — la règle de cache ne s'applique donc pratiquement à rien d'utile | `vite.config.ts` vs `agents/soilgrids_agent.py` |
| Synchronisation hors-ligne | `fflineSync.ts` (file d'attente en localStorage) n'est importé par aucun fichier : **aucune synchronisation des données** | `fflineSync.ts` |
| Conclusion | Sans réseau : l'application s'ouvre, mais aucun diagnostic, ITK ni AgriBot ne fonctionne |

---

## 10. PARCOURS COMPLET D'UN DIAGNOSTIC (petite surface, compte connecté)

```mermaid
sequenceDiagram
  actor U as Producteur
  participant F as SoilAnalysisFlow.tsx
  participant AN as analyse.py::initialiser_analyse
  participant IA as ia.py::classer_espece
  participant DG as diagnostic.py::post_diagnostic_fusion
  participant SG as soilgrids_agent::query_soilgrids
  participant PE as pedologique_agent
  participant CA as capteur_agent
  participant DR as drone_ia_agent::agreger_especes_observees
  participant FU as fusion_agent::fusionner_diagnostics
  participant IT as itk.py::post_itk
  participant OM as Open-Meteo
  participant DB as Supabase

  U->>F: ouvre /analyse-sol-v2
  F->>F: obtenirPosition() (GPS ou repli)
  F->>AN: POST /api/analyse/initialiser {lat, lon, user_id}
  AN->>SG: query_soilgrids(lat, lon)
  SG-->>AN: texture %, pH, C, N, CEC, confiance
  AN->>DB: INSERT parcelle, zone n°1, diagnostic initial (SoilGrids)
  AN-->>F: soilgrids, zone_id, diagnostic_id
  U->>F: photo(s) de végétation (facultatif)
  F->>IA: POST /api/ia/espece (une photo)
  IA-->>F: top-3 espèces + texture indiquée
  U->>F: confirme l'espèce, saisit le capteur, fait le test pédologique (facultatif)
  F->>DG: POST /api/diagnostic/fusion {lat, lon, test_pedologique?, mesures_capteur, especes_observees?, zone_id, diagnostic_id}
  DG->>SG: query_soilgrids (2e appel)
  DG->>PE: evaluer_test_pedologique(...)
  DG->>CA: evaluer_mesures_capteur(...)
  DG->>DR: agreger_especes_observees(...)
  DG->>FU: fusionner_diagnostics({drone_ia, pedologique, soilgrids, capteur})
  FU-->>DG: texture_finale, confiance, regle_appliquee, divergences, recommandation, ph
  DG->>DB: UPDATE du diagnostic initial (texture SoilGrids, pH retenu, NPK, sources_json)
  DG-->>F: résultats des agents + fusion + diagnostic_id
  F->>IT: POST /api/itk {texture_finale, ph (ph_final), fusion_diagnostic, npk_disponible, surface, saison:"hivernage", zone_id, diagnostic_id}
  IT->>IT: recommander_cultures → calculer_fertilisation (qualitative)
  IT->>OM: ET0 + pluie du jour
  IT->>IT: _calculer_bilan_hydrique → calculer_semis → valider_itk → traçabilité (diagnostic + ITK)
  IT->>DB: INSERT itk + tracabilite_itk ; lecture vidéos
  IT-->>F: ITK complet + vidéos
  F-->>U: small-result (ou small-anomaly si désaccord modéré/fort)
```

En mode démo : mêmes appels, sans `user_id`, `zone_id` ni `diagnostic_id`, donc aucune écriture en base.

---

## 11. SÉCURITÉ ET CONFIGURATION

### 11.1 Variables d'environnement (noms uniquement)

| Fichier | Variable | Rôle | Obligatoire ? |
|---|---|---|---|
| `backend/.env` | `DATABASE_URL` | Connexion Postgres Supabase (`postgresql+asyncpg://…`) | Pour toute route qui touche la base |
| | `MISTRAL_API_KEY` | Chat + embeddings | Pour AgriBot et l'embedding des savoirs |
| | `FRONTEND_ORIGINS` | Origines CORS (défaut localhost:5173 et :3001) | Non |
| | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Upload Storage des médias | Pour `/api/savoirs/{id}/media` |
| | `HF_MODEL_ID` | Modèle Hugging Face de repli | Non (BioCLIP prioritaire) |
| | `CORS_ORIGIN_REGEX` | Domaines ngrok autorisés (valeur par défaut dans le code) | Non |
| `.env.local` (racine) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Auth Supabase côté navigateur | Oui |
| | `VITE_API_BASE_URL` | Adresse du backend (`''` = passer par le proxy Vite, utile pour ngrok ; absent = `http://localhost:8000`) | Non |
| | `VITE_GEMINI_API_KEY`, `VITE_GEMINI_PROJECT_ID` | Restes d'une ancienne intégration, lus par aucun code actuel [À CONFIRMER] | Non |
| `docker-compose.yml` | `VITE_MISTRAL_API_KEY` (argument de build) | Obsolète : plus utilisé par le front | Non |

`backend/.env.example` ne documente que `DATABASE_URL` et `FRONTEND_ORIGINS`. Il n'existe pas de `.env.example` pour le front. `.env`, `.env.*` et `*.local` sont ignorés par git (`.gitignore`).

### 11.2 Authentification

| Point | Réalité | Fichier |
|---|---|---|
| Comptes | Supabase Auth (e-mail + mot de passe) côté navigateur | `pages/AuthPage.tsx`, `App.tsx` |
| Code OTP d'inscription | Généré **dans le navigateur** (`Math.random`), envoyé par EmailJS, puis comparé dans le navigateur | `pages/AuthPage.tsx` |
| Backend | Ne vérifie aucun jeton Supabase ; fait confiance au `user_id` reçu | toutes les routes |
| Clé Mistral | Uniquement côté serveur (proxy `/api/agribot/chat` et `/repondre`) | `services/mistral_chat.py` |

### 11.3 Points faibles constatés

| Point faible | Risque | Fichier |
|---|---|---|
| `user_id` non authentifié | N'importe qui connaissant un identifiant peut lire `/historique/carte`, `/dernier-diagnostic`, la liste de ses conversations, ou créer des données à son nom | `routers/historique.py`, `routers/agribot.py`, `routers/parcelles.py` |
| RLS contournée par le backend | La connexion directe Postgres ignore la RLS | `database.py` |
| OTP vérifié côté client | Contournable en modifiant le code du navigateur | `pages/AuthPage.tsx` |
| Identifiants EmailJS écrits en dur | Identifiants publics par nature, mais visibles dans le code | `pages/AuthPage.tsx` |
| Routes sans limite de débit | `/api/agribot/*` et `/api/ia/espece` peuvent consommer le quota Mistral / le CPU | `routers/agribot.py`, `routers/ia.py` |
| `GET /api/parcelles/{id}` et `/zonage` | Lecture par identifiant sans contrôle de propriétaire | `routers/parcelles.py`, `routers/drone.py` |
| CORS | `allow_credentials=True` + regex ngrok | `main.py`, `config.py` |

---

## 12. TESTS

Commande lancée le 2026-10-11 : `backend/venv/Scripts/python.exe -m pytest -q` → **50 passed** (≈ 48 s).

| Fichier | Fonctions de test | Ce qui est couvert |
|---|---|---|
| `tests/test_fusion_agent.py` | 19 | Arbitrage de la texture (cas d'accord, de désaccord faible / modéré / fort, une seule source de terrain, SoilGrids seul, aucune source), pH (SoilGrids > capteur, niveaux d'écart), le capteur ne touche jamais la texture, recommandations de nouvelle mesure |
| `tests/test_fusion_vegetation.py` | 7 | La végétation dans la fusion : photos confirmées, espèce corrigée (confiance 0,65), photos incertaines ignorées |
| `tests/test_fertilisation_agent.py` | 4 | Aucune dose si NPK non validé, absent, ou une seule valeur non validée ; branche quantitative si tout est validé |
| `tests/test_irrigation_agent.py` | 2 | Exemple chiffré du mémoire (besoin net 19 900 L, besoin brut ≈ 22 111 L avec tolérance) ; besoin net jamais négatif |
| `tests/test_bioclip_integration.py` | 13 | Top-3 ordonné ; tête BioCLIP chargée et classes connues ; Acacia tortilis sans texture ; modèle en panne → `modele_non_disponible` ; endpoint `/api/ia/espece` ; agrégation des photos ; fusion sans test pédologique ; initialisation sans compte et avec SoilGrids en panne |

(Le total de 50 est supérieur à la somme des fonctions comptées : certains tests sont paramétrés.)

Non testé automatiquement : agent Culture, agent Semis, agent Validation, agent SoilGrids en réel (réseau), Open-Meteo réel, routes ITK et AgriBot, garde-fous AgriBot (évalués à part par `scripts/evaluer_agribot.py`, résultats dans `scripts/resultats_evaluation_agribot.md`), RAG, base de données, zonage DBSCAN, tout le front (aucun test front), inférence BioCLIP complète avec une vraie image d'arbre.

---

## 13. LANCER LE PROJET

Prérequis : Node 20+ [À CONFIRMER version minimale], Python 3.11, un projet Supabase avec `schema.sql` et les migrations `002` à `013` exécutés, une clé Mistral.

```bash
# --- Backend ---
cd backend
python -m venv venv
venv\Scripts\activate            # Windows (source venv/bin/activate sous Linux/Mac)
pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt   # scikit-learn est figé à 1.8.0 (version d'entraînement de la tête BioCLIP)
# créer backend/.env avec DATABASE_URL, MISTRAL_API_KEY (+ SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
uvicorn app.main:app --reload --port 8000
```

```bash
# --- Front (à la racine) ---
npm install --legacy-peer-deps   # conflit de dépendances Teachable Machine / TensorFlow.js
# créer .env.local avec VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (et éventuellement VITE_API_BASE_URL)
npm run dev                      # http://localhost:3001
npm run build                    # build de production dans dist/
```

```bash
# --- Docker ---
docker compose --env-file .env.local build    # les VITE_* sont figés au moment du build
docker compose up -d                          # backend :8000, front :3001
```

```bash
# --- Tests ---
cd backend
venv\Scripts\python -m pytest -q
```

```bash
# --- Ingestion RAG (ponctuel) ---
cd backend
venv\Scripts\python -m scripts.ingest_corpus_agribot   # [À CONFIRMER forme exacte d'appel des scripts]
```

Base de données : copier-coller `supabase/schema.sql` puis chaque migration dans l'ordre dans l'éditeur SQL de Supabase. Le catalogue vidéo se charge avec `backend/data/AgriBot_Corpus/videos_wolof_insert.sql`.

Remarque : le premier appel à `/api/ia/espece` télécharge BioCLIP depuis Hugging Face (connexion Internet nécessaire, quelques centaines de Mo [À CONFIRMER taille]). L'image Docker du backend ne copie que `app/` : **le dossier `modeles_ia/` n'est pas copié dans l'image** (`backend/Dockerfile :: COPY app ./app`), donc BioCLIP n'est pas disponible dans le conteneur.

---

## 14. ÉCARTS AVEC LA MÉTHODOLOGIE DU MÉMOIRE

Les écarts « bloquants » relevés le 2026-10-10 sur la fusion ont été **corrigés** par les commits du 2026-10-10 (voir ci-dessous). Restent les écarts suivants.

| Point | Méthodologie | Code actuel | Fichier | Gravité |
|---|---|---|---|---|
| Hiérarchie texture | Test pédologique + végétation co-validés > SoilGrids | **Conforme** (`cd88624`) | `agents/fusion_agent.py` | Corrigé |
| Hiérarchie fertilité (pH) | SoilGrids > capteur | **Conforme** : `ph_final` = SoilGrids d'abord ; pH enregistré en base et envoyé à l'ITK = `ph_final` | `fusion_agent.py`, `routers/diagnostic.py`, `SoilAnalysisFlow.tsx` | Corrigé (la fertilité N-P-K, elle, n'est pas arbitrée) |
| Arbitrage à 3 niveaux | Faible / modéré / fort | **Conforme** : distance dans le triangle textural, écart de pH, recommandation de nouvelle mesure ; seuils marqués « à valider par un agronome » | `fusion_agent.py` | Corrigé (seuils à valider) |
| 4 sources utilisées | Pédologie, végétation, capteur, SoilGrids | Les 4 atteignent la fusion depuis l'interface ; le capteur ne sert qu'au pH et au contexte (jamais à la texture, conformément à la méthodologie) | `SoilAnalysisFlow.tsx` | Corrigé |
| **Structure fonctionnelle** | Le diagnostic produit texture + structure fonctionnelle + fertilité | **Absente** : aucun code, aucune colonne en base ; l'infiltration et le ressuyage saisis par l'utilisateur sont stockés mais pas classés | `pedologique_agent.py`, `models.py` | Important |
| Ordre du test pédologique | Source de la fusion, réalisée aux mêmes points que le capteur, **avant** la fusion | Avant la fusion, facultatif (texture laissée vide = test non envoyé). L'idée d'un test « optionnel après la fusion » (pour affiner) a été discutée mais n'est **pas** implémentée | `SoilAnalysisFlow.tsx` | À trancher |
| Zonage grande parcelle | Zones homogènes par drone, un ITK par zone | Backend DBSCAN prêt mais non appelé ; **une seule zone** ; surface calculée par 4 coins GPS | `routers/drone.py`, `SoilAnalysisFlow.tsx` | Important |
| Entrée « petite / grande surface » | Le drone sert aux parcelles **hétérogènes**, quelle que soit la surface (section 6.2) | Choix par surface (< 1 ha / > 1 ha) | `SoilAnalysisFlow.tsx` | À trancher |
| Table espèce → texture | Seules Guiera (« dior » sableux) et Piliostigma ont un lien direct avec la texture ; A. senegal / seyal fixent l'azote (zones salées), Faidherbia et Anogeissus indiquent la fertilité, A. tortilis fixe l'azote, Balanites n'indique rien | Le code associe une texture à 6 espèces (ex. Faidherbia → limoneux, Acacia senegal / seyal → sableux) | `agents/drone_ia_agent.py :: TABLE_ESPECE_TEXTURE` | Important [À CONFIRMER avec l'agronome] |
| Valeurs fictives du capteur | Mesures réelles du capteur | Champs préremplis (pH 6,2, humidité 45, N 40, P 20, K 30, conductivité 0,8) envoyés comme mesures si non modifiés ; température et luminosité jamais envoyées | `SoilAnalysisFlow.tsx` | Important |
| Irrigation | ET0 (Penman-Monteith) → ETc → net → brut → volume | Chaîne conforme ; ET0 pris tel quel chez Open-Meteo (FAO-56) et non recalculé ; un seul jour de prévision ; Kc de mi-saison uniquement ; arrondi du besoin brut avant multiplication par la surface (22 100 L au lieu de ≈ 22 111 L dans l'exemple) | `agents/irrigation_agent.py` | Mineur |
| Règle de prudence N-P-K | Pas de dose sans calibration validée | **Conforme**, à 3 niveaux : capteur (drapeau toujours vrai), fertilisation (mention qualitative), AgriBot (blocage déterministe des doses) | `capteur_agent.py`, `fertilisation_agent.py`, `agribot_postcontrole.py :: contient_dose_chiffree` | Conforme |
| AgriBot ne calcule rien | Reformule les résultats | Pas de calcul agronomique ; consigne + garde-fous anti-chiffres. Mais il peut répondre en « conseil général » avec ses propres connaissances (étiqueté et non vérifié) | `agribot_prompt.py`, `routers/agribot.py` | Mineur |
| Savoirs endogènes vs science | Présentés avec leur niveau de validation, sans trancher | Règle codée dans le prompt ; mais la table des savoirs est vide, donc jamais exercé en pratique | `agribot_prompt.py`, `rag.py` | Important |
| Choix de culture | Croise sol, fertilité, climat, saison | Texture + pH + saison (fixée à « hivernage ») ; le climat est ignoré | `agents/culture_agent.py`, `SoilAnalysisFlow.tsx` | Mineur |
| Végétation indicatrice | « Huit catégories retenues » (section 4.2.1) | 8 classes dont Acacia tortilis (sans texture associée) : **conforme** à la version actuelle du document | `modeles_ia/bioclip/classes.json` | Conforme |
| Taille du dataset | « environ 200 images par espèce » (sections 4.2.3 et 15) | 1 069 images pour 8 espèces, soit ≈ 134 par espèce | `modeles_ia/bioclip/resume.json` | À mettre à jour dans le mémoire |

## 15. CODE MORT ET ÉLÉMENTS OBSOLÈTES

| Élément | Constat | Fichier |
|---|---|---|
| `fflineSync.ts` | Importé nulle part (et nom de fichier tronqué) | racine |
| `pages/AuthContext.tsx` | Ancien contexte d'auth en localStorage, importé nulle part (le vrai `useAuth` est dans `App.tsx`) | `pages/` |
| `pages/DensityCalculatorPage.tsx` | Retirée du routage (formule différente de l'agent Semis) | `pages/` |
| `pages/MarketplacePage.tsx` | Aucune route | `pages/` |
| `components/GeoScanner.tsx` + `utils/geoUtils.ts` | Importés nulle part ailleurs qu'entre eux | `components/`, `utils/` |
| `pages/SoilAnalysisPage.tsx` + `public/my_model/` + TensorFlow.js + Teachable Machine | Route `/analyse-sol` encore active mais hors menu ; écrit dans une table `analyses` absente des scripts SQL ; source du conflit de dépendances (`--legacy-peer-deps`) | `pages/`, `public/`, `package.json` |
| Commentaires périmés | `ZoneHomogeneCreate` et `drone_inference_service.py` parlent encore d'un agent Drone/IA « stub » ou recommandent EfficientNet, alors que BioCLIP est utilisé | `schemas.py`, `services/drone_inference_service.py` |
| Écrans simulés de la grande surface | `large-auto-confirmed`, `large-auto-scanning`, `large-auto-fertility`, `GRID_ZONES` (fausses doses) : hors parcours mais toujours dans le code | `pages/SoilAnalysisFlow.tsx` |
| `RESERVE_UTILE_MM_PAR_TEXTURE` | Ancienne table, plus utilisée par l'agent Irrigation | `agents/cultures_reference.py` |
| Routes jamais appelées par le front | `/api/diagnostic/soilgrids`, `/api/diagnostic/capteur`, `/api/itk/{id}/tracabilite`, `/api/parcelles/{id}`, `/drone/images`, `/zonage`, `/api/savoirs/{id}/media`, `/api/agribot/contexte` | `routers/` |
| `README.md` | Décrit Gemini, Teachable Machine, la route `/admis`, une page météo et des variables Gemini : ne correspond plus à la plateforme | racine |
| `VITE_MISTRAL_API_KEY` dans Docker | Argument de build obsolète | `docker-compose.yml`, `Dockerfile` |
| `VITE_GEMINI_*` dans `.env.local` | Lus par aucun code | `.env.local` |
| `venv/` à la racine | Environnement Python sans usage (ignoré par git) | racine |
| `dist/` | Ancien build local (ignoré par git) | racine |
| `backend/*.log` | Journaux locaux | `backend/` |

---

## 16. RÉSUMÉ EN 10 LIGNES

1. Solide : backend FastAPI propre, agents SMA séparés et documentés, ITK complet avec traçabilité ligne par ligne (y compris l'arbitrage du diagnostic).
2. Solide : règle de prudence N-P-K respectée de bout en bout (capteur, fertilisation, AgriBot).
3. Solide : AgriBot RAG sur 2422 fragments (40 documents), avec garde-fous déterministes, historique, vidéos et cartes de variétés.
4. Solide : modèle BioCLIP crédible (89,7 % de précision, 99,1 % en top-3, validation croisée 88,7 %), 50 tests qui passent.
5. Solide depuis le 2026-10-10 : la fusion suit la méthodologie (deux hiérarchies, trois niveaux de désaccord, recommandation de nouvelle mesure), et les quatre sources atteignent la fusion depuis l'interface.
6. Solide : tout le travail est commité ; initialisation SoilGrids à l'ouverture, enregistrement d'un diagnostic initial complété par la fusion.
7. Fragile : la **structure fonctionnelle** n'existe pas (ni code, ni colonne) alors que la méthodologie la demande.
8. Fragile : le capteur est prérempli de **valeurs fictives** envoyées comme mesures ; le zonage en plusieurs zones n'est pas branché ; la table espèce → texture ne suit pas la section 4.2.1.
9. Fragile : l'authentification (le backend ne vérifie aucun jeton), le hors-ligne (aucun diagnostic sans réseau), et BioCLIP absent de l'image Docker.
10. À faire : écrans simulés à supprimer, `README.md` à réécrire, version de scikit-learn figée à 1.8.0 pour que la tête BioCLIP se charge.

---

## 17. LISTE DES [À CONFIRMER]

1. Version de Postgres / pgvector côté Supabase, et versions non figées dans `requirements.txt` (les versions installées sont indiquées au §2).
2. Emplacement du notebook d'entraînement BioCLIP et du dataset de 1069 images ; origine des photos ; méthode de séparation entraînement / test (par arbre ou par site ? risque de fuite si plusieurs photos du même arbre).
3. Matrice de confusion du modèle (non présente dans le dépôt).
4. Temps d'inférence réel de BioCLIP (seulement « ~0,5 s CPU » dans un commentaire) et taille du téléchargement du modèle.
5. Usage exact de `GET /api/savoirs/{id}` par le front.
6. `VITE_GEMINI_API_KEY` / `VITE_GEMINI_PROJECT_ID` : lus par aucun code actuel, mais encore présents dans `.env.local`.
7. Forme exacte d'appel des scripts d'ingestion (`python -m scripts.…` ou `python scripts/…`).
8. Version minimale de Node (l'image Docker utilise Node 20).
9. Existence réelle de la table `analyses` dans le projet Supabase (utilisée par l'ancienne page `/analyse-sol`, absente des scripts SQL).
10. Seuils de l'arbitrage (20 / 40 points de pourcentage pour la texture, 0,5 / 1 pour le pH) et centres des classes de texture : marqués « à valider par un agronome » dans le code.
11. Table espèce → texture : lien avec la section 4.2.1 de la méthodologie (voir §14).
12. Définition et seuils de la **structure fonctionnelle** (classes, règles à partir de l'infiltration et du ressuyage).
13. Ordre du test pédologique (avant la fusion, comme documenté, ou optionnel après) et critère d'entrée petite / grande surface (surface ou hétérogénéité).
14. Valeurs préremplies du capteur : à supprimer ?
15. Architecture exacte du modèle Teachable Machine de `public/my_model/` (MobileNet ?) et son usage éventuel.
16. Déploiement visé (Docker existe, mais l'image backend ne contient pas `modeles_ia/`).
