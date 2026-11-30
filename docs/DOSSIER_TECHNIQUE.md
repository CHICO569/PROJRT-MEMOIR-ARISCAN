# Dossier technique AgriScan+ — préparation de la soutenance

> Rédigé le 2026-10-11 à partir du code de la branche `agribot-v2` (commit `cd88624`), des configurations, des migrations et de `ETAT_PLATEFORME.md`.
> Règle suivie : **seulement ce qui est dans le code, les configs et les documents du dépôt**. Ce qui n'est pas vérifiable est marqué **[À CONFIRMER]** ; la liste complète est au §11.
> Deux mises en garde à connaître avant d'aller devant le jury :
> - La pile technique réelle n'est **pas** Flask / Groq / MongoDB / MobileNetV2-Keras / Google Colab. C'est FastAPI, Mistral, Supabase (Postgres + pgvector), BioCLIP + régression logistique. Ces autres noms ne doivent pas être cités comme utilisés.
> - Certains éléments sont encore au stade de prototype (capteur saisi à la main et prérempli, structure fonctionnelle non codée, zonage en plusieurs zones non branché). Ils sont listés au §10 : mieux vaut les dire soi-même que se les faire relever.

---

## 1. Pitch de 1 minute

**AgriScan+ aide un producteur du bassin arachidier à savoir ce que vaut son sol et ce qu'il peut y faire, à partir de son téléphone.**

C'est un **système multi-agents** : des petits programmes spécialisés, chacun responsable d'une seule source d'information — les cartes de sol mondiales SoilGrids, les tests manuels du producteur (boulette, sédimentation), un capteur de sol, et la végétation que l'on voit sur la parcelle (reconnue par un modèle d'IA). Un agent de **fusion** compare ces sources et arbitre quand elles ne sont pas d'accord, en suivant des règles de priorité écrites dans la méthodologie, jamais par une simple moyenne. Un deuxième groupe d'agents en tire un **itinéraire technique** : quelle culture, quelle irrigation, combien de semences, avec la justification de chaque chiffre.

Tous les calculs agronomiques sont **déterministes** (formules écrites, reproductibles). L'IA ne sert qu'à deux choses : reconnaître une espèce sur une photo, et **expliquer** les résultats en langage simple via l'assistant AgriBot — qui ne calcule rien.

Tout repose sur des outils **gratuits ou ouverts** (SoilGrids, Open-Meteo, BioCLIP, Supabase), tourne **sans carte graphique** et reste utilisable sur un téléphone via une application web installable.

---

## 2. Architecture générale

```mermaid
flowchart LR
  subgraph TEL["Téléphone / navigateur (PWA React)"]
    UI[Pages React<br/>SoilAnalysisFlow, AgriBot, Carte, Savoirs]
    SW[Service worker<br/>cache de l'application]
  end

  subgraph API["Backend FastAPI (Python)"]
    R[Routeurs<br/>analyse, diagnostic, itk, ia, agribot...]
    SMA1[SMA Diagnostic<br/>SoilGrids, Pédologique, Capteur,<br/>Drone/IA, Fusion]
    SMA2[SMA ITK<br/>Culture, Fertilisation, Irrigation,<br/>Semis, Validation]
    BC[Inférence BioCLIP<br/>CPU]
    AB[AgriBot<br/>intention, RAG, prompt, garde-fous]
  end

  subgraph SUPA["Supabase"]
    PG[(Postgres + pgvector)]
    AU[Auth]
    ST[Storage médias]
  end

  EXT1[(SoilGrids ISRIC)]
  EXT2[(Open-Meteo)]
  EXT3[(Mistral API)]
  HF[(Hugging Face<br/>poids BioCLIP)]

  UI -->|HTTP /api| R
  UI -->|connexion| AU
  R --> SMA1
  R --> SMA2
  R --> AB
  SMA1 --> BC
  SMA1 -.-> EXT1
  SMA2 -.-> EXT2
  AB -.-> EXT3
  BC -.->|1er démarrage| HF
  R --> PG
  AB --> PG
  R --> ST
```

**Lecture en 3 phrases.** Le navigateur ne parle qu'au backend pour tout ce qui est agronomique ; il ne parle directement à Supabase que pour se connecter. Le backend appelle les services externes (SoilGrids, Open-Meteo, Mistral) à la place du navigateur, ce qui garde la clé Mistral côté serveur. La base contient les résultats (parcelles, diagnostics, ITK, traçabilité) et le corpus de documents de l'assistant.

---

## 3. Le système multi-agents (SMA) de diagnostic

### 3.1 Principe

Un « agent » d'AgriScan+ est **une fonction Python** spécialisée dans une source d'information. Elle reçoit des données et renvoie un dictionnaire de forme commune : `source`, une clé `texture` (ou ses propres mesures) et un `niveau_confiance` (`faible`, `moyen`, `eleve`). Les agents **ne se parlent pas entre eux** : le routeur FastAPI les appelle dans un ordre fixe et transmet les résultats à l'agent de fusion (`backend/app/routers/diagnostic.py :: post_diagnostic_fusion`).

### 3.2 Les agents de diagnostic, un par un

| Agent | Fichier :: fonction | Entrées | Sorties | Ce qu'il fait |
|---|---|---|---|---|
| **SoilGrids** | `agents/soilgrids_agent.py :: query_soilgrids` | latitude, longitude | % argile / sable / limon (0-5 cm), pH, carbone, azote, CEC (0-30 cm, moyenne pondérée), confiance | Interroge l'API mondiale SoilGrids v2.0 (ISRIC, maille de 250 m). Confiance selon le nombre de propriétés manquantes. Si l'API est en panne : erreur signalée, la fusion continue sans lui |
| **Pédologique** | `agents/pedologique_agent.py :: evaluer_test_pedologique` | texture ressentie (sableux, limoneux, argileux, sablo-argileux) ; facultatifs : sédimentation, infiltration, ressuyage, couleur | classe de texture, argile estimée, confiance | Valide les saisies du producteur. Confiance = nombre de tests complémentaires réalisés (sur 4) |
| **Capteur** | `agents/capteur_agent.py :: evaluer_mesures_capteur` | pH, humidité, température, N, P, K, conductivité, luminosité (tous facultatifs) | mesures validées, anomalies, NPK « indicatif » | Écarte les valeurs hors plage plausible (pH 3-10…). **N, P, K sont toujours marqués `indicatif_non_valide`** : le capteur n'est pas calibré |
| **Drone/IA (végétation)** | `agents/drone_ia_agent.py :: classifier_image_unique`, `agreger_especes_observees` | photo(s) de plantes ; espèces confirmées par l'utilisateur | espèce dominante, texture indiquée, confiance | Le modèle BioCLIP propose 3 espèces ; le producteur confirme ; l'espèce donne une indication de texture (table `TABLE_ESPECE_TEXTURE`). Une espèce corrigée à la main reçoit une confiance fixe de 0,65 |
| **Fusion** | `agents/fusion_agent.py :: fusionner_diagnostics` | les 4 résultats ci-dessus (chacun peut être absent) | texture finale, pH retenu, confiance, règle appliquée, divergences, recommandation | Arbitre — voir §3.4 |

### 3.3 Communication et ordre d'appel

Ordre fixe : SoilGrids → Pédologique (si fourni) → Capteur (si fourni) → Drone/IA (si des espèces sont confirmées) → Fusion. Le routeur enregistre ensuite le résultat dans la table `diagnostics`, avec les sorties brutes de chaque agent (`sources_json`).

Deux détails à bien connaître :
- **Initialisation** : dès l'ouverture de l'analyse, le front envoie la position GPS à `POST /api/analyse/initialiser`. Le backend interroge SoilGrids et enregistre un *diagnostic initial*. La fusion le **complète** ensuite au lieu d'en créer un second (`routers/analyse.py`).
- **Du diagnostic à l'ITK** : le passage est fait par le **front** (il reçoit la fusion et renvoie texture, pH, NPK à `POST /api/itk`). Le backend ne chaîne pas les deux SMA lui-même.

### 3.4 Fusion, comparaison, conflit, confiance

La fusion applique **deux hiérarchies différentes**, comme la méthodologie (section 5.5) :

| Propriété | Priorité |
|---|---|
| **Texture / structure** | Test pédologique **et** végétation au même niveau (ils se confirment l'un l'autre) **>** SoilGrids. Le capteur ne mesure pas la texture : il n'y participe jamais |
| **pH / fertilité** | SoilGrids **>** capteur |

**Pourquoi deux hiérarchies ?** Pour la texture, l'observation de terrain (on touche le sol, on voit les plantes) vaut mieux qu'une estimation satellitaire à 250 m. Pour la fertilité chimique, c'est l'inverse : le capteur n'est pas calibré, SoilGrids est la meilleure référence disponible.

**Comparer.** Chaque source est ramenée à une classe de texture et à un point (sable %, argile %). La *distance* entre deux points mesure le désaccord : moins de 20 points = **faible**, 20 à 40 = **modéré**, plus de 40 = **fort**. Pour le pH : écart < 0,5 faible, < 1 modéré, ≥ 1 fort. *(Seuils et centres de classes marqués « à valider par un agronome » dans le code.)*

**Résoudre un conflit.** Exemples :
- Test pédologique et végétation sont d'accord → c'est retenu, confiance **élevée** (seul cas possible).
- Ils divergent et SoilGrids est disponible → on retient celle des deux dont le point est le plus proche de SoilGrids, qui sert d'arbitre ; confiance au plus « moyen » (ou « faible » si le désaccord est fort).
- Une seule source de terrain → confiance plafonnée à « moyen ».
- SoilGrids seul → « moyen » au plus.
- Rien → pas de texture, confiance « faible » et demande d'une nouvelle mesure.

**Le désaccord n'est jamais caché** : il est écrit dans `divergences`, accompagné d'une **recommandation** de nouvelle mesure (refaire le test de la boulette à 2-3 endroits, prendre d'autres photos…). Côté interface, l'écran « désaccord » ne s'affiche que s'il est modéré ou fort.

**Limite à dire honnêtement.** La « structure fonctionnelle » du sol (infiltration, ressuyage) demandée par la méthodologie n'est pas encore calculée : ces mesures sont enregistrées mais pas classées. Seules la texture et le pH sont arbitrés.

### 3.5 Diagramme de séquence : de la parcelle à l'ITK

```mermaid
sequenceDiagram
  actor U as Producteur
  participant F as Front (SoilAnalysisFlow)
  participant AN as /api/analyse/initialiser
  participant IA as /api/ia/espece
  participant DG as /api/diagnostic/fusion
  participant FU as Agent Fusion
  participant IT as /api/itk
  participant DB as Supabase
  participant SG as SoilGrids
  participant OM as Open-Meteo

  U->>F: ouvre l'analyse
  F->>AN: position GPS
  AN->>SG: texture, pH...
  AN->>DB: diagnostic initial
  U->>F: photos de végétation (facultatif)
  F->>IA: une photo
  IA-->>F: 3 espèces probables
  U->>F: confirme l'espèce, saisit capteur et test de sol
  F->>DG: toutes les données
  DG->>SG: (2e appel)
  DG->>FU: SoilGrids, pédologique, capteur, végétation
  FU-->>DG: texture finale, pH, confiance, divergences
  DG->>DB: complète le diagnostic
  DG-->>F: résultat de la fusion
  F->>IT: texture, pH, NPK, surface, saison
  IT->>OM: ET0 et pluie du jour
  IT->>IT: Culture, Fertilisation, Irrigation, Semis, Validation
  IT->>DB: ITK + traçabilité
  IT-->>F: itinéraire technique complet
  F-->>U: résultats expliqués
```

### 3.6 Comment le SMA a été construit, étape par étape

Reconstitué à partir de l'historique git et des commentaires du code :

1. **Cadrage (avant le code)** : la méthodologie du mémoire fixe les agents, les formules et les hiérarchies. Le code cite ses sections (4.1 à 4.4 pour les sources, 5 pour le SMA, 5.5 pour la fusion, 7 pour l'ITK, 14 pour la traçabilité).
2. **16 sept. 2026** : backend FastAPI complet — les 4 premiers agents de diagnostic, la première fusion, les 5 agents ITK, et le front branché dessus. Même jour : persistance en base et colonne `npk_indicatif_non_valide` pour la règle de prudence.
3. **24 sept.** : tests pytest, traçabilité ITK ligne par ligne, migrations (RAG, zonage drone, traçabilité).
4. **1er oct.** : une vidéo explicative par section de l'ITK.
5. **10 oct.** : modèle BioCLIP intégré (remplace un module « stub » qui ne renvoyait rien), initialisation SoilGrids à l'ouverture, la végétation entre dans la fusion, puis **réécriture de la fusion** pour respecter exactement les deux hiérarchies et les trois niveaux de désaccord de la méthodologie.

La fusion est passée d'un arbitrage simple (texture seulement) à l'arbitrage conforme parce qu'un contrôle écart par écart avec la méthodologie avait montré que la première version ne la respectait pas.

### 3.7 Pourquoi un SMA plutôt qu'un script ou une moyenne pondérée ?

| Question | Réponse fondée sur le code |
|---|---|
| Pourquoi pas une moyenne pondérée ? | Les sources ne mesurent pas la même chose et n'ont pas la même fiabilité selon la propriété. Une moyenne de « sableux » et « argileux » donne un sol qui n'existe pas. L'arbitrage choisit une valeur, signale le désaccord et dit comment le lever |
| Pourquoi pas un seul gros script ? | Un agent par source : on teste (50 tests), on remplace ou on retire une source sans toucher aux autres (le capteur, ou SoilGrids en panne, n'arrête pas le diagnostic) et on sait **qui** a produit **quoi** (traçabilité, section 14 de la méthodologie) |
| Est-ce un « vrai » SMA ? | Soyons précis : ce sont des **fonctions spécialisées coordonnées par un orchestrateur**, sans autonomie, sans messages échangés ni framework d'agents. Cela respecte la logique de la méthodologie (spécialisation, hiérarchie, arbitrage, traçabilité) avec la plus grande simplicité possible pour un L3 |

---

## 4. Les agents ITK (itinéraire technique)

Appelés dans l'ordre par `routers/itk.py :: post_itk` : Culture → Fertilisation → Irrigation → Semis → Validation. Référentiel de 5 cultures (arachide, mil, sorgho, niébé, maïs) dans `agents/cultures_reference.py`, **signalé « à valider par un agronome »**.

| Agent | Fichier | Formule / règle réelle |
|---|---|---|
| **Culture** | `culture_agent.py :: recommander_cultures` | `score = 0,5 × texture + 0,3 × pH + 0,2 × saison`. Texture : 1 compatible, 0,5 tolérée ou inconnue, 0 sinon. pH : 1 dans l'intervalle de la culture, baisse linéaire jusqu'à 0 à une unité d'écart. Saison : 1 si favorable, 0,2 sinon. La meilleure note est retenue |
| **Fertilisation** | `fertilisation_agent.py :: calculer_fertilisation` | **Règle de prudence** : si une seule valeur N, P ou K est absente ou non validée, **aucune dose** n'est donnée, seulement la mention « recommandation quantitative non validée — analyse complémentaire recommandée ». La formule quantitative existe (`mg/kg × 0,20 m × 1400 kg/m³ × 0,01`, déficit = besoin − disponibilité) mais, le capteur étant toujours « non validé », elle n'est **jamais atteinte** aujourd'hui |
| **Irrigation** | `irrigation_agent.py :: calculer_besoin_irrigation` | `ETc = ET0 × Kc` ; `pluie efficace = 0,7 × pluie` ; `besoin net = max(ETc − pluie efficace − réserve utile, 0)` ; `besoin brut = besoin net / efficience (0,9)` ; `volume (L) = mm × surface (m²)`. ET0 et pluie du jour viennent d'Open-Meteo ; la réserve utile dépend de la texture (7 à 20 mm par 10 cm) |
| **Semis** | `semis_agent.py :: calculer_semis` | `n_plants = densité/ha × surface / 10 000` ; `semences (kg) = n_plants × PMG(g) / (1000 × taux de germination) / 1000` |
| **Validation** | `validation_agent.py :: valider_itk` | 5 contrôles de cohérence entre agents : score de culture ≥ 0,4 ; cohérence de la mention de prudence ; même texture et besoin net ≤ 15 mm/jour ; surface et nombre de plants cohérents ; même culture partout |

**Traçabilité** (`routers/itk.py`) : chaque chiffre de l'ITK est enregistré dans `tracabilite_itk` avec sa source, l'agent responsable, la règle appliquée et le niveau de confiance — y compris, en tête, la règle d'arbitrage du diagnostic (texture et pH).

---

## 5. Le modèle d'IA de reconnaissance de la végétation

| Élément | Contenu |
|---|---|
| **But** | Reconnaître 8 espèces d'arbres/arbustes indicateurs de sol et en déduire une indication de texture |
| **Classes** | Acacia senegal, A. seyal, A. tortilis, Anogeissus leiocarpus, Balanites aegyptiaca, Faidherbia albida, Guiera senegalensis, Piliostigma reticulatum |
| **Architecture** | **BioCLIP** (encodeur d'images ViT-B/16, pré-entraîné sur le vivant, **gelé**) + **régression logistique** (scikit-learn, C = 3) sur les caractéristiques normalisées. C'est un « linear probe » : seule la petite tête est entraînée |
| **Pipeline d'inférence** | Photo → BioCLIP extrait un vecteur → la régression donne les probabilités des 8 espèces → top-3 → l'utilisateur confirme → l'espèce donne une texture indiquée |
| **Données** | 1 069 images : 855 entraînement / 107 validation / 107 test |
| **Résultats (test)** | Précision **89,7 %** ; top-3 **99,1 %** ; F1 macro **0,898** ; validation croisée 5 plis **88,7 % ± 1,45** ; BioCLIP seul, sans entraînement : 35,5 % |
| **Point faible** | Acacia senegal (rappel 0,64). Pas de matrice de confusion dans le dépôt |
| **Seuils de confiance** | ≥ 0,85 élevé ; ≥ 0,65 moyen ; sinon faible (et alors aucune texture n'est déduite) |
| **Fichiers** | `backend/modeles_ia/bioclip/` (tête `bioclip_classifier.joblib` ≈ 33 Ko, `classes.json`, `resume.json`, `classification_report.txt`, `cross_validation.json`) ; code d'inférence : `backend/app/services/drone_inference_service.py` ; route : `POST /api/ia/espece` |
| **En cas de panne** | Statut `modele_non_disponible`, jamais d'espèce inventée ; l'interface propose le choix manuel parmi les 8 espèces |
| **Entraînement** | Notebook et images **absents du dépôt** [À CONFIRMER : où, comment les photos ont été collectées, séparation par arbre ou au hasard] |

Un ancien modèle Teachable Machine (5 classes de sol, `public/my_model/`) subsiste pour la page `/analyse-sol`, qui n'est plus dans le menu.

---

## 6. AgriBot

**Ce que c'est.** Un assistant conversationnel (français, wolof limité) qui répond aux questions du producteur et **explique** les résultats de ses diagnostics.

| Élément | Réalité |
|---|---|
| **LLM** | Mistral `ministral-8b-latest`, via le backend (la clé n'est jamais dans le navigateur). Gemini a été abandonné : compte bloqué côté API |
| **RAG** | Question → embedding `mistral-embed` (1024 dimensions) → recherche par similarité cosinus (pgvector, index HNSW) dans **2 422 fragments de 40 documents** (FAO, ISRA, DAPSA, IFDC, CIRAD, ICRISAT, cours USSEIN, catalogue variétal, fiches maladies tomate) → 5 passages au maximum, similarité ≥ 0,78, 2 fragments maximum par document |
| **Contexte étiqueté** | Le prompt sépare quatre provenances : `[DONNÉES_PARCELLE]` (résultats des agents), `[SCIENTIFIQUE]` (documents), `[SAVOIR_LOCAL]` (savoirs de producteurs, avec votes), conseil général (non vérifié, préfixé) |
| **Pourquoi il ne calcule rien** | Le prompt interdit tout calcul et toute conversion ; toute dose ou rendement chiffré hors des données de la parcelle est interdit ; et ce n'est pas seulement une consigne : des **garde-fous codés** vérifient la réponse après coup (voir ci-dessous). Les calculs relèvent des agents, déterministes et traçables |
| **Garde-fous déterministes** | Répétition en boucle (régénération), nombres absents du contexte (régénération puis suppression des phrases), dose chiffrée (réponse remplacée), rendement chiffré, « savoir local » inventé, date de semis pluvial incohérente, nettoyage du markdown (`services/agribot_postcontrole.py`) |
| **Fiabilité affichée** | Élevée (données de parcelle), moyenne (sources documentaires), faible (conseil général ou garde-fou déclenché) |
| **Plus** | Mémoire de conversation (10 derniers messages), panneau d'historique, cartes de variétés construites depuis les fiches ISRA, vidéos Access Agriculture, dictée et lecture vocale en français |
| **Évaluation** | Jeu de 40 questions (`scripts/evaluer_agribot.py`, résultats dans `scripts/resultats_evaluation_agribot.md`), calibration du seuil (`scripts/calibrer_seuil_rag.py`) |
| **Limites** | Wolof : qualité limitée, pas de voix. Savoirs endogènes : table vide, donc la partie « savoir local » n'a jamais été exercée avec de vraies données. Mode « conseil général » = connaissances du modèle, non vérifiées |

---

## 7. Base de données

Supabase (Postgres). Création : `supabase/schema.sql` puis `supabase/migrations/002` à `013`, exécutées à la main.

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
  CONVERSATIONS ||--o{ MESSAGES_AGRIBOT : contient
```

| Table | Rôle |
|---|---|
| `parcelles` | Une parcelle (un point GPS, une surface) rattachée à un compte |
| `zones_homogenes` | Zones d'une parcelle (une seule en pratique aujourd'hui) |
| `diagnostics` | Résultat de la fusion : texture (% SoilGrids), pH retenu, NPK, niveau de confiance, `sources_json` (sorties brutes de chaque agent) |
| `itk` | Culture, fertilisation, irrigation, semis (JSON) liés à un diagnostic |
| `tracabilite_itk` | Une ligne par chiffre : valeur, source, agent, règle, confiance |
| `savoirs_endogenes`, `savoirs_votes` | Savoirs de producteurs et votes de validation (embedding pour le RAG) |
| `references_institutionnelles` | Corpus RAG (2 422 fragments, embeddings 1024 dim) |
| `conversations`, `messages_agribot` | Historique d'AgriBot |
| `ressources_video` | 91 vidéos Access Agriculture |

Points à connaître : le backend se connecte **directement** à Postgres, donc la sécurité par lignes (RLS) de Supabase ne s'applique pas à lui ; il fait confiance au `user_id` reçu. Au 2026-10-10, seules `references_institutionnelles` (2 422) et `ressources_video` (91) contenaient des données.

---

## 8. Choix technologiques

Arguments transversaux : **A** = gratuit / open source ; **B** = faible connectivité ; **C** = PC sans GPU NVIDIA ; **D** = simplicité (niveau L3) ; **E** = données ouvertes africaines.
Pour les « alternatives écartées » : seules celles **documentées dans le dépôt** sont affirmées ; les autres sont indiquées comme alternatives courantes **[À CONFIRMER : non tranché par écrit dans le projet]**.

| Technologie | Rôle | Pourquoi (arguments) | Alternatives écartées | Limite |
|---|---|---|---|---|
| **Python 3.11** | Langage du backend et des agents | Lisible, bibliothèques scientifiques (D, A) | — | Plus lent que d'autres langages, sans conséquence ici |
| **FastAPI + Uvicorn** | API REST, validation par Pydantic, documentation auto | Léger, asynchrone, simple (A, D) | Flask, Django : alternatives courantes [À CONFIRMER] | Aucune authentification intégrée : à ajouter |
| **Pydantic v2** | Validation des entrées/sorties | Erreurs claires (HTTP 422) fournies avec FastAPI (D) | — | — |
| **SQLAlchemy 2 async + asyncpg** | Accès à Postgres | Standard, asynchrone (A) | — | Pas d'outil de migration automatique : SQL à la main |
| **Supabase (Postgres, Auth, Storage)** | Base, comptes, médias | Offre gratuite, tout-en-un, pgvector inclus (A, D) | MongoDB cité à tort dans certains documents : **non utilisé** | Dépendance à un service tiers ; RLS contournée par le backend |
| **pgvector (HNSW)** | Recherche de passages similaires (RAG) | Dans la même base que le reste : pas de base vectorielle séparée (A, D) | Index ivfflat : remplacé par HNSW (migrations 010 et 013) pour de meilleures performances | Qualité dépend des embeddings |
| **SoilGrids v2.0 (ISRIC)** | Texture, pH, carbone, azote depuis le GPS | Données ouvertes et mondiales, couvrent l'Afrique (A, E) | Analyse en laboratoire : coûteuse et lente | Maille 250 m ; incertitudes locales ; API parfois indisponible (pannes constatées) ; pas de cache |
| **Open-Meteo** | ET0 et pluie du jour | Gratuit, sans clé, ET0 FAO-56 fourni (A) | Station météo locale : pas disponible | Un seul jour de prévision utilisé |
| **BioCLIP + régression logistique** | Reconnaître les espèces indicatrices | Modèle pré-entraîné sur le vivant, entraînement léger sur CPU : 3,7 min d'extraction (A, C, D) | **EfficientNet** (mentionné dans un commentaire) ; Keras/MobileNetV2 : non utilisé. Réentraîner un grand réseau : demande un GPU (C) | 1 069 images seulement ; Acacia senegal moins bien reconnu ; dataset non fourni |
| **PyTorch (CPU) + open_clip** | Exécuter BioCLIP | Version CPU : pas de GPU nécessaire (C) | Version CUDA : écartée dans le Dockerfile (plusieurs Go inutiles) | Premier chargement lent ; poids téléchargés depuis Hugging Face |
| **scikit-learn** | Tête de classification, DBSCAN | Simple, léger (A, C, D) | — | Version figée à 1.8.0 pour pouvoir relire la tête sauvegardée |
| **Hugging Face (Hub)** | Source des poids BioCLIP (et modèle de repli optionnel) | Hébergement gratuit de modèles (A) | — | Réseau requis au premier lancement |
| **Mistral (chat + embeddings)** | Réponses d'AgriBot, RAG | API accessible, bon en français (D) | **Gemini : abandonné** (compte bloqué côté API, non récupérable) ; Groq : non utilisé | Service payant au-delà des quotas ; dépend du réseau ; modèle 8B limité en wolof |
| **React 19 + TypeScript + Vite 6** | Interface | Écosystème large, rechargement rapide (A, D) | — | Pas de tests automatiques du front |
| **Tailwind CSS 4** | Styles | Rapide à écrire, sans fichier CSS lourd (D) | — | — |
| **vite-plugin-pwa (Workbox)** | Application installable, cache | Utilisable sur téléphone sans magasin d'applications (B, A) | Application native : plus coûteuse | **Le hors-ligne est partiel** : l'application s'ouvre sans réseau mais aucun diagnostic n'est possible |
| **HashRouter (react-router)** | Navigation en `#/…` | Fonctionne sur un hébergement statique sans réglage serveur (D) | — | URL moins jolies |
| **Leaflet / react-leaflet** | Carte des parcelles | Libre, léger (A, B) | Google Maps : payant | Fond de carte en ligne |
| **framer-motion, lucide-react** | Animations, icônes | Confort d'usage | — | — |
| **@supabase/supabase-js** | Connexion des comptes côté navigateur | Intégré à Supabase | — | OTP d'inscription vérifié côté navigateur (contournable) |
| **EmailJS** | Envoi du code OTP par e-mail | Pas de serveur de messagerie à gérer (D) | — | Identifiants visibles dans le code |
| **TensorFlow.js + Teachable Machine** | Ancienne analyse du sol par photo (`/analyse-sol`) | Rapide à prototyper | Remplacé par le parcours à fusion | Plus dans le menu ; architecture exacte [À CONFIRMER] |
| **Docker + Nginx** | Conteneurs front et back | Déploiement reproductible (D) | — | L'image backend ne copie pas `modeles_ia/` : le modèle BioCLIP n'y serait pas [À CONFIRMER] |
| **ngrok** | Tester sur téléphone en 4G | Gratuit (A) | — | Adresse qui change à chaque redémarrage (gérée par une regex CORS) |
| **pytest** | Tests backend | Standard (A, D) | — | 50 tests : agents de fusion, fertilisation, irrigation, intégration BioCLIP ; rien sur le front ni AgriBot en test automatique |

---

## 9. Vingt-cinq questions probables du jury

**1. Pourquoi un système multi-agents ?**
Chaque source (satellite, test manuel, capteur, végétation) a sa propre fiabilité et ses propres limites. Un agent par source permet de les tester séparément, de continuer si l'une manque, et de savoir précisément qui a produit quel résultat. L'agent de fusion applique ensuite les règles de priorité de la méthodologie.

**2. Vos agents sont-ils vraiment autonomes ?**
Non, et nous le disons : ce sont des fonctions Python spécialisées, appelées dans un ordre fixe par un orchestrateur. Elles n'échangent pas de messages entre elles. Nous avons gardé la logique d'un SMA (spécialisation, hiérarchie, arbitrage, traçabilité) avec le minimum de complexité, ce qui est adapté à un projet de Licence.

**3. Pourquoi ne pas faire simplement une moyenne des sources ?**
Parce qu'une moyenne de « sableux » et « argileux » donne un sol qui n'existe pas, et qu'elle cache le désaccord. Notre fusion choisit une valeur selon une hiérarchie, mesure le désaccord (faible, modéré, fort), l'enregistre et recommande une nouvelle mesure si nécessaire.

**4. Quelle source l'emporte, et pourquoi ?**
Pour la texture : le terrain (test pédologique et végétation, qui se confirment) l'emporte sur SoilGrids, car on touche le sol alors que SoilGrids est une estimation à 250 m. Pour le pH : SoilGrids l'emporte sur le capteur, car le capteur n'est pas calibré.

**5. Que se passe-t-il si les sources sont en désaccord ?**
La fusion mesure l'écart dans le triangle des textures. Faible : on retient la valeur, sans alarme. Modéré ou fort : la confiance baisse, le désaccord est tracé et l'application recommande de refaire une mesure. SoilGrids sert d'arbitre quand le test manuel et la végétation divergent.

**6. D'où viennent vos seuils de 20 et 40 points ?**
Ce sont des valeurs de travail, marquées « à valider par un agronome » dans le code. Elles correspondent à la distance entre classes voisines (moins de 20) et éloignées (plus de 40) dans le triangle textural. Elles doivent être validées avant tout usage réel.

**7. Pourquoi vos agents ITK n'utilisent-ils pas l'IA ?**
Parce que la dose, le volume d'eau ou la quantité de semences doivent être reproductibles et justifiables. Une formule écrite (ETc = ET0 × Kc, etc.) peut être vérifiée par un agronome ; la sortie d'un modèle de langage, non.

**8. Pourquoi AgriBot ne calcule-t-il rien ?**
Un modèle de langage peut se tromper dans un calcul ou inventer un chiffre. Le prompt le lui interdit, et des garde-fous codés vérifient la réponse : un nombre absent du contexte déclenche une régénération ou une suppression, une dose d'engrais est bloquée. Il explique les résultats des agents, il ne les produit pas.

**9. Pourquoi aucune dose d'engrais n'est-elle jamais donnée ?**
Parce que le capteur N-P-K n'est pas calibré : ses valeurs sont marquées « indicatives, non validées ». La règle de prudence de la méthodologie interdit alors une dose chiffrée ; l'application dit que l'analyse complémentaire est recommandée. La formule quantitative existe dans le code mais n'est volontairement jamais déclenchée tant que la calibration manque.

**10. Votre capteur existe-t-il vraiment ?**
Pas de liaison matérielle pour l'instant : les valeurs sont saisies à la main. Les champs sont encore préremplis de valeurs d'exemple, ce qui est un défaut connu que nous voulons supprimer. Le capteur n'influence que le pH (et seulement en l'absence de SoilGrids) ; il ne détermine jamais la texture ni une dose.

**11. Comment avez-vous entraîné le modèle de reconnaissance ?**
Par transfert : BioCLIP, modèle pré-entraîné sur le vivant, reste gelé et extrait des caractéristiques de chaque photo ; nous n'entraînons qu'une régression logistique par-dessus, sur 855 images (107 pour la validation, 107 pour le test). Cela tourne sur un ordinateur ordinaire, sans carte graphique. [Le notebook n'est pas dans le dépôt : à préparer pour la soutenance.]

**12. Quelle est la précision du modèle ?**
89,7 % sur le jeu de test, 99,1 % si l'on accepte les 3 meilleures propositions (c'est ce que l'interface montre), 88,7 % ± 1,45 en validation croisée. Sans notre tête de classification, BioCLIP seul atteint 35,5 %. L'espèce la plus difficile est Acacia senegal.

**13. Le test de 107 images est-il fiable ?**
Il est petit (≈ 13 images par classe) ; c'est pourquoi nous avons ajouté une validation croisée à 5 plis, qui donne un résultat cohérent. Un risque de fuite existe si plusieurs photos d'un même arbre se retrouvent à la fois en entraînement et en test [À CONFIRMER : méthode de séparation].

**14. Que fait l'application si la photo n'est pas une plante connue ?**
Si la probabilité est faible (< 0,65), aucune texture n'est déduite et la source est ignorée. L'utilisateur confirme de toute façon l'espèce : on ne fusionne que des espèces validées par une personne.

**15. Pourquoi une espèce végétale indique-t-elle une texture ?**
Certaines espèces poussent surtout sur certains sols (le guiera sur sol sableux, par exemple). Notre table espèce → texture est un simple lexique. Attention : sa conformité avec la section 4.2.1 de la méthodologie reste à confirmer avec l'agronome ; une partie des espèces y sont présentées comme indicatrices de fertilité ou de fixation d'azote plutôt que de texture.

**16. Pourquoi Mistral et pas Gemini ou GPT ?**
Gemini a été utilisé d'abord, puis abandonné : le compte est bloqué côté API et non récupérable. Mistral convient en français et offre à la fois le chat et les embeddings. Les appels passent par le backend pour ne jamais exposer la clé.

**17. Qu'est-ce que le RAG et pourquoi l'utiliser ?**
Au lieu de laisser le modèle répondre de mémoire, on retrouve d'abord les passages pertinents de nos 40 documents agricoles (FAO, ISRA, etc.) et on les lui fournit avec la question. La réponse cite alors ses sources et reste ancrée dans des documents. Le seuil de similarité (0,78) a été calibré sur un jeu de questions.

**18. Comment évaluez-vous AgriBot ?**
Un jeu de 40 questions et un script d'évaluation (`scripts/evaluer_agribot.py`), plus des corrections issues de plusieurs revues successives (règle N-P-K, savoir local inventé, hallucination d'un ravageur, date de semis). Résultats dans `scripts/resultats_evaluation_agribot.md`.

**19. L'application marche-t-elle sans internet ?**
En partie seulement. L'application s'ouvre grâce au cache PWA, mais le diagnostic dépend de SoilGrids, d'Open-Meteo et du backend ; AgriBot dépend de Mistral. Il n'y a pas encore de synchronisation hors-ligne. C'est une limite que nous assumons et une priorité d'amélioration.

**20. Que se passe-t-il si SoilGrids est en panne ?**
Le diagnostic continue avec les autres sources et signale l'erreur. Nous avons constaté des pannes pendant les essais ; un cache et des nouvelles tentatives automatiques sont prévus mais pas encore codés.

**21. Les calculs d'irrigation sont-ils fiables ?**
La chaîne est celle de la FAO (ETc = ET0 × Kc, besoin net, puis brut avec l'efficience), vérifiée par un test sur l'exemple chiffré du mémoire. Limites : un seul jour de prévision, coefficient de culture de mi-saison uniquement, et ET0 fourni par Open-Meteo plutôt que recalculé.

**22. Les données de la base sont-elles protégées ?**
Partiellement. Supabase protège les accès directs par des règles par ligne, mais le backend s'y connecte directement et fait confiance à l'identifiant envoyé par le navigateur : il ne vérifie pas de jeton. C'est une faiblesse que nous avons identifiée ; la vérification du jeton est la première étape d'un passage en production.

**23. Pourquoi un ordinateur sans GPU est-il suffisant ?**
Parce que nous n'entraînons pas de gros réseau : BioCLIP est gelé et seule une régression logistique est entraînée (quelques minutes). L'inférence tourne sur processeur avec la version CPU de PyTorch.

**24. Que fait votre application de plus qu'une application existante ?**
Elle croise des sources que d'autres outils séparent, **explique ses désaccords** au lieu de les cacher, justifie chaque chiffre de l'itinéraire technique, et s'appuie sur des données ouvertes adaptées à l'Afrique de l'Ouest. Elle intègre aussi des savoirs endogènes validés par vote (la fonction est écrite, la base est encore vide).

**25. Qu'est-ce qui n'est pas terminé ?**
La structure fonctionnelle du sol (infiltration, ressuyage), le découpage d'une grande parcelle en plusieurs zones (le code de zonage existe mais n'est pas relié à l'interface), la liaison réelle avec un capteur, le hors-ligne complet, l'authentification du backend, et la validation des seuils par un agronome. Tout cela est listé dans ce dossier.

---

## 10. Limites assumées et perspectives

**Limites actuelles**

| Limite | Détail |
|---|---|
| Capteur | Saisie manuelle ; champs préremplis de valeurs d'exemple (à retirer) ; température et luminosité jamais transmises |
| Structure fonctionnelle | Absente (ni calcul ni colonne) |
| Zonage | Une seule zone par parcelle ; DBSCAN codé mais non branché ; écrans « scan de 37 zones » simulés encore dans le code, hors parcours |
| Seuils | Seuils de désaccord, centres des classes de texture et référentiel des cultures « à valider par un agronome » |
| Table espèce → texture | Non alignée sur la section 4.2.1 pour certaines espèces |
| Saison | Fixée à « hivernage » dans l'interface ; le climat n'entre pas dans le choix de la culture |
| SoilGrids | Maille 250 m, pannes, pas de cache |
| Hors-ligne | Application seulement, pas de données |
| Sécurité | Pas de vérification de jeton côté backend ; OTP vérifié côté navigateur ; pas de limite de débit |
| Données | Base quasi vide (aucun diagnostic réel enregistré, aucun savoir endogène) ; dataset d'images et notebook absents du dépôt |
| Wolof | Génération de qualité limitée, pas de voix |
| Entrée petite / grande surface | Choisie par la surface, alors que la méthodologie (section 6.2) parle d'hétérogénéité |

**Perspectives**

1. Valider les seuils, le référentiel de cultures et la table espèce → texture avec un agronome.
2. Mettre en cache SoilGrids et ajouter des nouvelles tentatives automatiques.
3. Calibrer le capteur pour pouvoir lever la règle de prudence N-P-K de façon contrôlée.
4. Coder la structure fonctionnelle à partir de l'infiltration et du ressuyage, avec une source.
5. Relier le zonage DBSCAN à l'interface (un ITK par zone homogène) et supprimer les écrans simulés.
6. Authentifier le backend (jeton Supabase), limiter le débit.
7. Synchronisation hors-ligne des saisies.
8. Collecter plus de photos par espèce, publier le notebook et le jeu de données, produire une matrice de confusion.
9. Alimenter la base de savoirs endogènes avec les producteurs.
10. Mettre à jour le document de méthodologie (nombre d'images par espèce : environ 134 en réalité, contre « environ 200 » écrit).

---

## 11. Liste des [À CONFIRMER]

1. **Pile technique citée ailleurs** : Flask, Groq, MongoDB, Google Colab, MobileNetV2/Keras ne sont **pas** dans le code. À ne pas citer sans preuve.
2. **Entraînement BioCLIP** : emplacement du notebook, du jeu de 1 069 images, origine des photos, méthode de séparation entraînement / test (par arbre ou au hasard). Matrice de confusion absente.
3. **Temps d'inférence** (~0,5 s sur CPU) : tiré d'un commentaire, non mesuré ; taille du téléchargement des poids BioCLIP.
4. **Seuils et centres de classes de la fusion** (20 / 40 points ; 0,5 / 1 pour le pH) : à valider par un agronome.
5. **Table espèce → texture** : conformité avec la section 4.2.1 de la méthodologie.
6. **Référentiel des 5 cultures** (Kc, densités, PMG, besoins NPK, intervalles de pH) : valeurs marquées à valider.
7. **Structure fonctionnelle** : définition, classes et seuils (aucun code).
8. **Ordre du test pédologique** : avant la fusion (actuel) ou facultatif après ; critère d'entrée petite / grande surface (surface ou hétérogénéité).
9. **Capteur** : valeurs préremplies à supprimer ; fiabilité N-P-K.
10. **Teachable Machine** (`public/my_model/`) : architecture exacte, usage éventuel.
11. **Déploiement visé** : Docker existe mais l'image backend ne copie pas `modeles_ia/` (le modèle BioCLIP n'y serait pas) ; hébergement cible non précisé.
12. **Versions** : Postgres et pgvector côté Supabase ; versions non figées dans `requirements.txt` (les versions installées sont dans `ETAT_PLATEFORME.md` §2) ; version minimale de Node.
13. **Table `analyses`** utilisée par l'ancienne page `/analyse-sol` : absente des scripts SQL du dépôt.
14. **Variables** `VITE_GEMINI_API_KEY` / `VITE_GEMINI_PROJECT_ID` : présentes dans `.env.local`, lues par aucun code actuel.
15. **Alternatives écartées** de chaque technologie (§8) : seules Gemini → Mistral, ivfflat → HNSW, torch CUDA → CPU et Teachable Machine → fusion sont documentées dans le dépôt ; les autres sont des alternatives courantes, pas des décisions écrites.
16. **Usage exact de `GET /api/savoirs/{id}`** par le front et forme d'appel des scripts d'ingestion (`python -m scripts.…`).
17. **Compatibilité du mémoire** : nombre d'images par espèce (≈ 134 réel contre « environ 200 » écrit).
