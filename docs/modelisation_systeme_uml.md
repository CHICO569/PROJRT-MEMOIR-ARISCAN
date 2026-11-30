# Modélisation Complète du Système AgriScan+ (UML & Architecture)

> **Projet :** AgriScan+ — Système d'Aide à la Décision Agricole & Multi-Agents (Mémoire Licence 3 AgroTIC)  
> **Auteur :** Soutenance de Mémoire  
> **Technologies réelles :** FastAPI (Python 3.11), Supabase (PostgreSQL + pgvector), React 19 (TypeScript, PWA), Mistral AI, BioCLIP (ViT-B/16).

---

## 1. Diagramme des Cas d'Utilisation (Use Case Diagram)

Ce diagramme montre les interactions entre les acteurs (Producteur agricole, Conseiller, Services externes/Système) et les fonctionnalités de l'application.

```mermaid
flowchart LR
    %% ACTEURS PRINCIPAUX (A GAUCHE)
    subgraph Acteurs_Principaux [" Acteurs Principaux "]
        direction TB
        User["<<acteur>>\nUtilisateur"]
        Prod["<<acteur>>\nProducteur «principal»"]
        Cons["<<acteur>>\nConseiller agricole «principal»"]
        Prod --|> User
        Cons --|> User
    end

    %% FRONTIERE DU SYSTEME (AU CENTRE)
    subgraph Systeme [" Système AgriScan+ "]
        direction TB

        %% Cas généraux de l'utilisateur
        UC_AUTH(["S'authentifier"])
        UC_CARTE(["Visualiser la carte"])
        UC_SAVOIR(["Consulter les savoirs"])
        UC_VOTE(["Voter pour un savoir"])
        UC_PARTAGER(["Partager un savoir"])

        %% Cas métier : Diagnostic & ITK
        UC_PARCELLE(["Enregistrer parcelle"])
        UC_DIAG(["Lancer un diagnostic\n---\nPoints d'extension :\najout_de_données"])
        UC_SOL(["Obtenir données du sol"])
        
        UC_PHOTO(["Photographier plante\n(Smartphone / Drone)"])
        UC_PEDO(["Tests pédologiques"])
        UC_CAPT(["Mesures du capteur"])
        
        UC_BOT(["Interroger AgriBot"])
        UC_ITK(["Consulter l'ITK"])
        UC_TRACE(["Consulter traçabilité"])

        %% RELATIONS D'INCLUSION
        UC_DIAG -.->|"<<include>>"| UC_SOL

        %% RELATIONS D'EXTENSION
        UC_VOTE -.->|"<<extend>>\n[Condition : si savoir ouvert]"| UC_SAVOIR
        UC_PHOTO -.->|"<<extend>>\n[Condition : si plante visible]"| UC_DIAG
        UC_PEDO -.->|"<<extend>>\n[Condition : si test réalisé]"| UC_DIAG
        UC_CAPT -.->|"<<extend>>\n[Condition : si capteur dispo]"| UC_DIAG
        UC_TRACE -.->|"<<extend>>\n[Condition : si demandé]"| UC_ITK
    end

    %% ACTEURS SECONDAIRES (A DROITE)
    subgraph Acteurs_Secondaires [" Acteurs Secondaires "]
        direction TB
        API_SOL["<<secondaire>>\nService sol (iSDAsoil/SoilGrids)"]
        API_BOT["<<secondaire>>\nService IA (Mistral)"]
        API_METEO["<<secondaire>>\nService météo (Open-Meteo)"]
    end

    %% ASSOCIATIONS ACTEURS PRINCIPAUX
    User --- UC_AUTH
    User --- UC_CARTE
    User --- UC_SAVOIR
    User --- UC_PARTAGER

    Prod --- UC_PARCELLE
    Prod --- UC_DIAG
    Prod --- UC_BOT
    Prod --- UC_ITK

    Cons --- UC_TRACE

    %% ASSOCIATIONS ACTEURS SECONDAIRES
    UC_SOL --- API_SOL
    UC_BOT --- API_BOT
    UC_ITK --- API_METEO
```

---

## 2. Diagramme d'Architecture et de Composants

Visualise la séparation entre le frontend PWA, le backend FastAPI (SMA), la persistance Supabase et les APIs tierces.

```mermaid
flowchart TB
    subgraph CLIENT["Frontend (Client PWA - React 19 + TypeScript)"]
        UI["Interface Utilisateur (SoilAnalysisFlow, AgriBot, Carte, Savoirs)"]
        SW["Service Worker (PWA Cache Workbox)"]
        S_AUTH["Client Supabase Auth (JWT)"]
    end

    subgraph BACKEND["Serveur d'Application FastAPI (Python 3.11)"]
        API["Routeurs API REST (/diagnostic, /itk, /analyse, /ia, /agribot)"]
        
        subgraph SMA_DIAG["SMA Diagnostic (Coopératif Hiérarchisé)"]
            A_ISDA["Agent iSDAsoil (30m)"]
            A_SG["Agent SoilGrids (250m)"]
            A_PEDO["Agent Pédologique"]
            A_CAPT["Agent Capteur"]
            A_DRONE["Agent Drone/IA (BioCLIP)"]
            A_FUSION["Agent Fusion & Arbitrage"]
        end

        subgraph SMA_ITK["SMA Itinéraire Technique (Séquentiel Pipeline)"]
            A_CULT["Agent Culture"]
            A_FERT["Agent Fertilisation"]
            A_IRRIG["Agent Irrigation"]
            A_SEMIS["Agent Semis"]
            A_VALID["Agent Validation"]
        end

        subgraph SERVICE_AI["Services IA & Assistant"]
            SERV_BOT["AgriBot (Intentions, Contexte, Garde-fous)"]
            SERV_RAG["Moteur RAG (pgvector Cosine Sim)"]
        end
    end

    subgraph CLOUD_DB["Base de Données Cloud (Supabase Managed PostgreSQL)"]
        DB_DATA[("Tables Relationnelles : parcelles, diagnostics, itk...")]
        DB_VEC[("pgvector : references_institutionnelles (1024d)")]
        AUTH_STORE[("Auth Schema : auth.users")]
        MEDIA_STORE[("Storage Bucket : photos / médias")]
    end

    subgraph EXTERNAL["Services Tiers & Données Satellitaires"]
        EXT_ISDA["API iSDAsoil Africa (30m)"]
        EXT_SG["API SoilGrids ISRIC (250m)"]
        EXT_METEO["API Open-Meteo (ET0 Penman-Monteith)"]
        EXT_MISTRAL["API Mistral AI (ministral-8b & mistral-embed)"]
    end

    UI -->|HTTP / JSON| API
    UI -->|Auth Directe| AUTH_STORE
    API --> SMA_DIAG
    API --> SMA_ITK
    API --> SERVICE_AI

    A_ISDA -.-> EXT_ISDA
    A_SG -.-> EXT_SG
    A_IRRIG -.-> EXT_METEO
    SERV_BOT -.-> EXT_MISTRAL
    SERV_RAG -.-> DB_VEC

    API -->|asyncpg SQLAlchemy| DB_DATA
    API --> MEDIA_STORE
```

---

## 3. Diagramme de Séquence : Parcours Diagnostic & Génération ITK

Ce diagramme détaille la chronologie exacte des échanges entre le smartphone, l'orchestrateur backend, les agents et la base de données.

```mermaid
sequenceDiagram
    autonumber
    actor User as Producteur / Conseiller
    participant Front as Frontend PWA (SoilAnalysisFlow)
    participant Routeur as Backend FastAPI (Routers)
    participant SMA_Diag as Agents Sol (iSDAsoil / SoilGrids)
    participant BioCLIP as Service IA (BioCLIP)
    participant Fusion as Agent Fusion (SMA)
    participant SMA_ITK as Agents ITK (SMA)
    participant Meteo as Service Météo (Open-Meteo)
    participant DB as Supabase PostgreSQL

    Note over User,Front: Précondition : Utilisateur authentifié (JWT) & Parcelle sélectionnée

    User->>Front: Ouvre le diagnostic sur la parcelle (GPS)
    Front->>Routeur: POST /api/analyse/initialiser (parcelle_id, lat, lon)
    
    par Requêtes sol simultanées
        Routeur->>SMA_Diag: query_isdasoil(lat, lon) [30m]
        Routeur->>SMA_Diag: query_soilgrids(lat, lon) [250m]
    end
    SMA_Diag-->>Routeur: Données physico-chimiques (30m et 250m)
    
    Routeur->>DB: Rattache à la parcelle existante + Crée diagnostic initial
    DB-->>Routeur: OK (id_diagnostic)
    Routeur-->>Front: Retourne diagnostic initial (données satellites)

    opt [si plante bio-indicatrice visible]
        User->>Front: Importe photo(s) (smartphone ou drone)
        Front->>Routeur: POST /api/ia/espece (image)
        Routeur->>BioCLIP: Inférence BioCLIP (ViT-B/16 + classification)
        BioCLIP-->>Routeur: Espèce identifiée + score + texture déduite
        Routeur-->>Front: Espèce reconnue affichée
    end

    opt [si capteur 8-en-1 disponible]
        User->>Front: Mesures sonde électronique (BLE / saisie manuelle)
    end

    opt [si test pédologique réalisé]
        User->>Front: Saisie tests manuels (toucher, boudin, sédimentation)
    end

    User->>Front: Valide « Lancer le diagnostic »
    Front->>Routeur: POST /api/diagnostic/fusion (lat, lon, pédologie, capteur, espèces)
    
    Routeur->>Fusion: fusionner_diagnostics(sources)
    Note over Fusion: Arbitrage texture : Terrain > Satellite<br/>Arbitrage pH : Satellite > Capteur
    Fusion-->>Routeur: Texture arbitrée, Confiance, Divergences
    
    Routeur->>DB: Met à jour Diagnostic (sources_json, confiance)
    DB-->>Routeur: OK
    Routeur-->>Front: Résultat fusion (texture finale, pH, NPK indicatif)

    Front->>Routeur: POST /api/itk (texture, pH, NPK, surface, lat, lon)
    Routeur->>SMA_ITK: Démarrer pipeline ITK
    
    SMA_ITK->>Meteo: query_meteo(lat, lon) (pluie utile, ET0 Penman-Monteith)
    Meteo-->>SMA_ITK: Prévisions pluviométrie & température
    
    Note over SMA_ITK: Calculs : Culture -> Fertilisation -> Irrigation -> Semis -> Validation
    SMA_ITK-->>Routeur: Recommandations complètes + Traçabilité des règles
    
    Routeur->>DB: INSERT itk & INSERT tracabilite_itk (1 ligne / règle)
    DB-->>Routeur: OK (id_itk)
    Routeur-->>Front: ITK validé + Fiches conseils agronomiques
    Front-->>User: Affichage du plan de culture personnalisé
```

---

## 4. Diagramme de Classes du Système Multi-Agents (SMA)

Bien que codés sous forme de fonctions pures pour optimiser la mémoire sur CPU, les agents structurent leurs interactions selon une architecture formelle orientée objets/modules :

```mermaid
classDiagram
    class DiagnosticInput {
        +float lat
        +float lon
        +TestPedologique test_pedologique
        +CapteurMesures mesures_capteur
        +List~EspeceObservee~ especes_observees
    }

    class BaseAgentResult {
        +string source
        +string niveau_confiance
        +List~string~ proprietes_manquantes
    }

    class IsdaSoilAgent {
        +query_isdasoil(lat, lon) BaseAgentResult
        -_get_isda_token() string
        -_fetch_property() dict
    }

    class SoilGridsAgent {
        +query_soilgrids(lat, lon) BaseAgentResult
        -_moyenne_ponderee_0_30cm() float
    }

    class PedologiqueAgent {
        +evaluer_test_pedologique(texture, sedimentation...) BaseAgentResult
    }

    class CapteurAgent {
        +evaluer_mesures_capteur(ph, humidite, npk...) BaseAgentResult
        -_filtrer_plages_plausibles() dict
    }

    class DroneIaAgent {
        +classifier_image_unique(image_bytes) dict
        +agreger_especes_observees(especes) BaseAgentResult
    }

    class FusionAgent {
        +fusionner_diagnostics(dict_sources) FusionResult
        -_arbitrer_texture() dict
        -_arbitrer_ph() dict
        -distance_texture(point_a, point_b) float
    }

    class FusionResult {
        +string texture_finale
        +string niveau_confiance_final
        +string regle_appliquee
        +List~Divergence~ divergences
        +dict ph_arbitre
    }

    class PipelineITK {
        +recommander_cultures(texture, ph, saison) List~CultureScore~
        +calculer_fertilisation(culture, npk_capteur) FertiResult
        +calculer_besoin_irrigation(lat, lon, culture, surface) IrrigResult
        +calculer_semis(culture, surface) SemisResult
        +valider_itk(sorties_agents) ValidationResult
    }

    IsdaSoilAgent ..|> BaseAgentResult : produit
    SoilGridsAgent ..|> BaseAgentResult : produit
    PedologiqueAgent ..|> BaseAgentResult : produit
    CapteurAgent ..|> BaseAgentResult : produit
    DroneIaAgent ..|> BaseAgentResult : produit

    BaseAgentResult --> FusionAgent : entrées
    FusionAgent --> FusionResult : produit
    FusionResult --> PipelineITK : alimente
```

---

## 5. Diagramme d'Activité : Workflow Utilisateur sur le Terrain

### Version Horizontale (Idéale pour PowerPoint 16:9 & Mémoire Word)

```mermaid
flowchart LR
    %% PHASE 1 : ACQUISITION INITIALE
    subgraph P1 [" 1. Initialisation Parcelle "]
        direction TB
        START(["Arrivée sur la parcelle"]) --> GPS["Relevé GPS automatique"]
        GPS --> SOIL["Interrogation iSDAsoil (30m)<br/>et SoilGrids (250m)"]
        SOIL --> DRONE["Vol drone ou photos smartphone<br/>envoi à l'application"]
        DRONE --> BIOCLIP["Modèle BioCLIP :<br/>classification automatique"]
    end

    %% PHASE 2 : HETEROGENEITE & ZONAGE
    subgraph P2 [" 2. Zonage & Mesures Terrain "]
        direction TB
        DECIS_HET{"Parcelle<br/>hétérogène ?"}
        
        DECIS_HET -- "Oui" --> DBSCAN["Zonage DBSCAN<br/>+ Carte homogène"]
        DBSCAN --> POINTS["Calcul des points de mesure"]
        
        DECIS_HET -- "Non" --> ZONE_UNIQ["Zone unique<br/>1 point de mesure"]
        
        POINTS --> CAPTEUR["Mesures capteur 8-en-1<br/>aux points indiqués"]
        ZONE_UNIQ --> CAPTEUR

        CAPTEUR --> DECIS_PEDO{"Tests pédologiques<br/>manuels ?"}
        
        DECIS_PEDO -- "Oui (optionnel)" --> TESTS_PTS["Tests au toucher & boudin<br/>+ Guide tutoriel labo"]
        DECIS_PEDO -- "Non" --> FUSION_IN["Prêt pour arbitrage"]
        TESTS_PTS --> FUSION_IN
    end

    %% PHASE 3 : ARBITRAGE SMA
    subgraph P3 [" 3. Arbitrage de la Fusion (SMA) "]
        direction TB
        FUSION["Agent Fusion :<br/>Arbitrage multi-sources"]
        
        DECIS_DESAC{"Niveau de<br/>désaccord ?"}
        FUSION --> DECIS_DESAC
        
        DECIS_DESAC -- "Faible ou modéré" --> DIAG_OK["Diagnostic fusionné<br/>Confiance ÉLEVÉE"]
        DECIS_DESAC -- "Fort" --> DIAG_WARN["Confiance FAIBLE<br/>Nouvelle mesure conseillée"]
    end

    %% PHASE 4 : RESTITUTION ITK & AGRIBOT
    subgraph P4 [" 4. Restitution ITK & Décision "]
        direction TB
        DIAG_OK --> ITK_OK["Génération ITK par zone<br/>(Semis, Ferti, Irrigation)"]
        DIAG_WARN --> ITK_COND["ITK conditionné<br/>à analyse complémentaire"]
        
        ITK_OK --> AGRIBOT["Consultation AgriBot<br/>(Français / Wolof)"]
        ITK_COND --> AGRIBOT
        
        AGRIBOT --> END(["Enregistrement du<br/>plan de campagne"])
    end

    %% LIAISONS ENTRE LES PHASES
    BIOCLIP --> DECIS_HET
    FUSION_IN --> FUSION
```

---

## 6. Diagramme de Séquence : Assistance Conversationnelle AgriBot (RAG & Wolof)

Ce diagramme modélise le cas d'utilisation **« Interroger AgriBot »**, montrant la recherche documentaire RAG (pgvector), l'inférence Mistral AI et le routage vers les 91 vidéos en vrai wolof d'Access Agriculture.

```mermaid
sequenceDiagram
    autonumber
    actor User as Producteur / Conseiller
    participant Front as Frontend PWA (AIChatPage)
    participant Routeur as Backend FastAPI (/api/agribot)
    participant RAG as Moteur RAG (pgvector 1024d)
    participant Mistral as Service IA (Mistral AI)
    participant Videos as Module Vidéos (Access Agriculture)
    participant DB as Supabase PostgreSQL

    User->>Front: Pose une question (Vocal/Texte en Français ou Wolof)
    Front->>Routeur: POST /api/agribot/chat (message, langue, parcelle_id)
    
    Routeur->>RAG: Recherche similarité cosinus (Embedding question)
    RAG-->>Routeur: Fiches techniques ISRA & références pertinentes

    Routeur->>Mistral: Générer réponse (Prompt sécurisé + RAG + Glossaire Wolof)
    Mistral-->>Routeur: Réponse vulgarisée rédigée

    Routeur->>Videos: Détecter mots-clés wolof (gerte, suuf, jiwu, roose...)
    Videos-->>Routeur: Vidéo pratique authentique en wolof identifiée (ex: Vidéo #12)

    Routeur->>DB: Sauvegarde messages (INSERT message user + assistant)
    DB-->>Routeur: OK (id_message)

    Routeur-->>Front: Réponse finale + Lecteur vidéo Wolof intégré
    Front-->>User: Affichage du conseil + Synthèse vocale / Vidéo
```

---

## 7. Diagramme de Séquence : Partage et Évaluation des Savoirs Endogènes

Ce diagramme modélise les cas d'utilisation **« Partager un savoir »** et l'extension **« Voter pour un savoir »**.

```mermaid
sequenceDiagram
    autonumber
    actor Auteur as Producteur Auteur
    actor Lecteur as Producteur Évaluateur
    participant Front as Frontend PWA (KnowledgePage)
    participant Routeur as Backend FastAPI (/api/savoirs)
    participant DB as Supabase PostgreSQL

    %% SCÉNARIO 1 : PARTAGE D'UN SAVOIR
    rect rgb(240, 248, 255)
        Note over Auteur,DB: Scénario 1 : Partage d'une pratique agroécologique
        Auteur->>Front: Rédige une pratique (titre, contenu, catégorie, langue)
        Front->>Routeur: POST /api/savoirs (titre, contenu, langue, user_id)
        Routeur->>DB: INSERT INTO savoirs (id_savoir, ..., #id_utilisateur)
        DB-->>Routeur: OK (id_savoir créé)
        Routeur-->>Front: Savoir publié avec succès
        Front-->>Auteur: Confirmation de publication dans la communauté
    end

    %% SCÉNARIO 2 : CONSULTATION ET VOTE PAR LES PAIRS
    rect rgb(255, 250, 240)
        Note over Lecteur,DB: Scénario 2 : Consultation et Vote par un pair («extend»)
        Lecteur->>Front: Ouvre la fiche d'un savoir partagé
        Front->>Routeur: GET /api/savoirs/{id}
        Routeur->>DB: SELECT savoirs + calcul moyenne des votes
        DB-->>Routeur: Données de la pratique + score actuel
        Routeur-->>Front: Affiche le contenu complet

        Lecteur->>Front: Clique sur « Voter utile (+1) »
        Front->>Routeur: POST /api/savoirs/{id}/votes (valeur=1, user_id)
        Routeur->>DB: INSERT INTO voter (#id_utilisateur, #id_savoir, valeur, date_vote)
        Note over DB: Contrainte d'unicité de la clé composite (1 seul vote par paysan)
        DB-->>Routeur: OK (Vote enregistré)
        Routeur-->>Front: Nouveau score consolidé
        Front-->>Lecteur: Affichage du score mis à jour (+1)
    end
```
