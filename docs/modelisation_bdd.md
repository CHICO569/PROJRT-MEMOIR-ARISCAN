# Modélisation de la Base de Données — AgriScan+

> Supabase (PostgreSQL 15 + pgvector) · 13 migrations · RLS activée sur toutes les tables

---

## 1. Diagramme Entité-Association (ER)

```mermaid
erDiagram
    AUTH_USERS {
        uuid id PK
    }

    PARCELLES {
        uuid id PK
        uuid user_id FK
        text nom
        double lat
        double lon
        numeric surface_m2
        timestamptz created_at
    }

    ZONES_HOMOGENES {
        uuid id PK
        uuid parcelle_id FK
        int numero_zone
        double point_mesure_lat
        double point_mesure_lon
        text classe_vegetation
        timestamptz created_at
    }

    DIAGNOSTICS {
        uuid id PK
        uuid zone_id FK
        numeric texture_argile
        numeric texture_sable
        numeric texture_limon
        numeric ph
        numeric azote
        numeric phosphore
        numeric potassium
        numeric conductivite_electrique
        boolean npk_indicatif_non_valide
        jsonb sources_json
        text niveau_confiance
        timestamptz created_at
    }

    ITK {
        uuid id PK
        uuid zone_id FK
        uuid diagnostic_id FK
        text culture_recommandee
        jsonb fertilisation_json
        jsonb irrigation_json
        jsonb densite_semis_json
        text niveau_confiance
        timestamptz created_at
    }

    TRACABILITE_ITK {
        uuid id PK
        uuid itk_id FK
        text champ
        text valeur
        text source
        text agent_responsable
        text regle_appliquee
        text niveau_confiance
        timestamptz created_at
    }

    SAVOIRS_ENDOGENES {
        uuid id PK
        uuid user_id FK
        text culture
        text zone_geo
        text saison
        text probleme
        text pratique
        text resultat
        text statut_validation
        text photo_url
        text audio_url
        text video_url
        vector embedding
        timestamptz created_at
    }

    SAVOIRS_VOTES {
        uuid id PK
        uuid savoir_id FK
        uuid user_id FK
        int valeur
        timestamptz created_at
    }

    REFERENCES_INSTITUTIONNELLES {
        uuid id PK
        text document_source
        text document_titre
        text document_url
        text organisme
        int chunk_index
        text contenu
        vector embedding
        timestamptz created_at
    }

    CONVERSATIONS {
        uuid id PK
        uuid user_id FK
        text titre
        timestamptz created_at
        timestamptz updated_at
    }

    MESSAGES_AGRIBOT {
        uuid id PK
        uuid user_id FK
        uuid conversation_id FK
        text role
        text contenu
        text intention
        jsonb sources
        jsonb videos
        text fiabilite
        timestamptz created_at
    }

    RESSOURCES_VIDEO {
        serial id PK
        text titre
        text titre_fr
        text theme
        text[] cultures
        text langue
        text url
        text url_fr
        text source
        text licence
    }

    AUTH_USERS ||--o{ PARCELLES : "possède"
    AUTH_USERS ||--o{ SAVOIRS_ENDOGENES : "contribue"
    AUTH_USERS ||--o{ SAVOIRS_VOTES : "vote"
    AUTH_USERS ||--o{ CONVERSATIONS : "ouvre"
    AUTH_USERS ||--o{ MESSAGES_AGRIBOT : "envoie"

    PARCELLES ||--o{ ZONES_HOMOGENES : "est découpée en"
    ZONES_HOMOGENES ||--o{ DIAGNOSTICS : "reçoit"
    ZONES_HOMOGENES ||--o{ ITK : "génère"

    DIAGNOSTICS ||--o| ITK : "alimente"
    ITK ||--o{ TRACABILITE_ITK : "trace"

    SAVOIRS_ENDOGENES ||--o{ SAVOIRS_VOTES : "reçoit"
    CONVERSATIONS ||--o{ MESSAGES_AGRIBOT : "contient"
```

---

## 2. Inventaire des tables

| # | Table | Rôle | Lignes attendues |
|---|---|---|---|
| 1 | `parcelles` | Données géographiques d'une parcelle agricole (GPS, surface) | Faible (1 par producteur) |
| 2 | `zones_homogenes` | Découpage spatial d'une parcelle en zones homogènes (DBSCAN) | Faible (1–10 par parcelle) |
| 3 | `diagnostics` | Résultats du SMA de diagnostic : texture, pH, NPK, niveau de confiance, sources JSON | Moyen |
| 4 | `itk` | Itinéraire Technique Cultural recommandé par zone | Moyen |
| 5 | `tracabilite_itk` | Trace ligne par ligne chaque chiffre de l'ITK : agent, règle, source | Élevé (5–10 lignes/ITK) |
| 6 | `savoirs_endogenes` | Pratiques agricoles locales soumises par les producteurs | Communautaire |
| 7 | `savoirs_votes` | Votes de validation communautaire (+1 / -1) par savoir | Communautaire |
| 8 | `references_institutionnelles` | Corpus RAG : 2 422 fragments de 40 documents (FAO, ISRA, DAPSA…) | Fixe (~2 422) |
| 9 | `conversations` | Sessions AgriBot d'un utilisateur | Moyen |
| 10 | `messages_agribot` | Messages échangés avec AgriBot (questions + réponses) | Élevé |
| 11 | `ressources_video` | Catalogue de vidéos Access Agriculture (wolof + français) | Fixe (~50) |

---

## 3. Types de données notables

| Colonne | Type | Raison |
|---|---|---|
| `embedding` (savoirs, références) | `vector(1024)` *(migration 003)* | pgvector — Mistral `mistral-embed` produit des vecteurs de dimension 1024 |
| `sources_json`, `fertilisation_json`, etc. | `jsonb` | Structures complexes et variables selon les agents, stockées sans schéma fixe |
| `cultures` (ressources_video) | `text[]` | Association multiple culture ↔ vidéo sans table pivot |
| `valeur` (savoirs_votes) | `int CHECK IN (-1, 1)` | Vote binaire négatif/positif |

---

## 4. Politiques de sécurité (Row Level Security)

| Table | Lecture | Écriture |
|---|---|---|
| `parcelles`, `zones_homogenes`, `diagnostics`, `itk`, `tracabilite_itk` | Utilisateur propriétaire uniquement | Backend (direct Postgres, contourne RLS) |
| `savoirs_endogenes` | Tout utilisateur authentifié | Utilisateur auteur uniquement |
| `savoirs_votes` | Tout utilisateur authentifié | Utilisateur votant uniquement (UNIQUE par paire) |
| `references_institutionnelles`, `ressources_video` | Tout utilisateur authentifié | Backend service_role uniquement |
| `conversations`, `messages_agribot` | Utilisateur propriétaire uniquement | Backend (direct Postgres) |

---

## 5. Index vectoriels (pgvector)

| Index | Table | Algorithme | Métrique |
|---|---|---|---|
| `savoirs_endogenes_embedding_hnsw_idx` *(migration 013)* | `savoirs_endogenes` | HNSW | Cosinus |
| `references_institutionnelles_embedding_hnsw_idx` *(migration 013)* | `references_institutionnelles` | HNSW | Cosinus |

---

## 6. Liens entre les modules

```mermaid
flowchart TD
    A["👤 Utilisateur (auth.users)"]
    B["🌾 Parcelle"]
    C["📍 Zone homogène"]
    D["🔬 Diagnostic (SMA)"]
    E["📋 ITK (SMA)"]
    F["📝 Traçabilité ITK"]
    G["💬 Conversation AgriBot"]
    H["✉️ Messages AgriBot"]
    I["📚 Références RAG"]
    J["🌿 Savoirs endogènes"]
    K["🎬 Vidéos"]

    A --> B --> C --> D --> E --> F
    A --> G --> H
    H -. "RAG via pgvector" .-> I
    H -. "RAG via pgvector" .-> J
    H -. "catalogue" .-> K
    D -. "contexte injecté dans le prompt" .-> H
```
