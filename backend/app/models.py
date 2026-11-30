import uuid
from datetime import datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import ForeignKey, Numeric, Integer, Text, DateTime, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# Dimension des embeddings RAG (mistral-embed — dimension fixe, pas de paramètre de
# réduction comme Gemini). Voir supabase/migrations/003_rag_mistral_dim.sql et
# app/services/embeddings.py pour le contexte de la bascule Gemini -> Mistral.
EMBEDDING_DIM = 1024


class Parcelle(Base):
    __tablename__ = "parcelles"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Référence auth.users(id), gérée par Supabase Auth — pas de table locale à mapper ici.
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    nom: Mapped[str] = mapped_column(Text, nullable=False)
    lat: Mapped[float] = mapped_column(nullable=False)
    lon: Mapped[float] = mapped_column(nullable=False)
    surface_m2: Mapped[float] = mapped_column(Numeric, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ZoneHomogene(Base):
    __tablename__ = "zones_homogenes"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    parcelle_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("parcelles.id"), nullable=False)
    numero_zone: Mapped[int] = mapped_column(Integer, nullable=False)
    point_mesure_lat: Mapped[float | None] = mapped_column(nullable=True)
    point_mesure_lon: Mapped[float | None] = mapped_column(nullable=True)
    # Espèce bio-indicatrice dominante du cluster (méthodologie section 5.2 : "produit
    # une carte des zones homogènes, identifie les végétations indicatrices") — ajouté
    # avec le vrai pipeline Drone/IA (agents/drone_ia_agent.py::traiter_batch_images).
    # Nullable : les zones créées manuellement (petite parcelle, section 6.1) n'ont
    # pas de végétation identifiée par drone.
    classe_vegetation: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Diagnostic(Base):
    __tablename__ = "diagnostics"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    zone_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("zones_homogenes.id"), nullable=False)
    texture_argile: Mapped[float | None] = mapped_column(Numeric, nullable=True)
    texture_sable: Mapped[float | None] = mapped_column(Numeric, nullable=True)
    texture_limon: Mapped[float | None] = mapped_column(Numeric, nullable=True)
    ph: Mapped[float | None] = mapped_column(Numeric, nullable=True)
    azote: Mapped[float | None] = mapped_column(Numeric, nullable=True)
    phosphore: Mapped[float | None] = mapped_column(Numeric, nullable=True)
    potassium: Mapped[float | None] = mapped_column(Numeric, nullable=True)
    conductivite_electrique: Mapped[float | None] = mapped_column(Numeric, nullable=True)
    # Toujours True quand des valeurs N-P-K viennent du capteur 8-en-1 (voir
    # agents/capteur_agent.py) : ce sont des indicateurs relatifs bruts, jamais une
    # dose quantitative validee. Regle de prudence methodologique du memoire (§10.13).
    npk_indicatif_non_valide: Mapped[bool] = mapped_column(nullable=False, default=True)
    sources_json: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    niveau_confiance: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ITK(Base):
    __tablename__ = "itk"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    zone_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("zones_homogenes.id"), nullable=False)
    diagnostic_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("diagnostics.id"), nullable=False)
    culture_recommandee: Mapped[str | None] = mapped_column(Text, nullable=True)
    fertilisation_json: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    irrigation_json: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    densite_semis_json: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    niveau_confiance: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class TracabiliteITK(Base):
    """Traçabilité persistée d'un ITK (méthodologie section 14) — TÂCHE 3bis. Avant
    cette table, routers/itk.py calculait bien une liste de traçabilité à chaque
    appel mais ne la sauvegardait jamais : perdue dès la réponse HTTP envoyée, donc
    invérifiable après coup (ex. à la soutenance, ou par AgriBot plus tard). Une ligne
    par élément de recommandation (pas un blob JSON unique) pour pouvoir interroger
    "d'où vient CE chiffre précis" indépendamment des autres."""

    __tablename__ = "tracabilite_itk"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    itk_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("itk.id"), nullable=False)
    champ: Mapped[str] = mapped_column(Text, nullable=False)
    valeur: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str | None] = mapped_column(Text, nullable=True)
    agent_responsable: Mapped[str] = mapped_column(Text, nullable=False)
    regle_appliquee: Mapped[str | None] = mapped_column(Text, nullable=True)
    niveau_confiance: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SavoirEndogene(Base):
    __tablename__ = "savoirs_endogenes"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Auteur de la soumission. Nullable pour rester compatible avec d'éventuelles lignes
    # existantes créées avant l'ajout de la colonne (migration alter table).
    user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    culture: Mapped[str | None] = mapped_column(Text, nullable=True)
    zone_geo: Mapped[str | None] = mapped_column(Text, nullable=True)
    saison: Mapped[str | None] = mapped_column(Text, nullable=True)
    probleme: Mapped[str | None] = mapped_column(Text, nullable=True)
    pratique: Mapped[str | None] = mapped_column(Text, nullable=True)
    resultat: Mapped[str | None] = mapped_column(Text, nullable=True)
    statut_validation: Mapped[str] = mapped_column(Text, server_default="non_valide")
    # NOTE : la colonne "votes" a été retirée (voir supabase/schema.sql) — le score est
    # désormais calculé en temps réel dans la vue `savoirs_avec_score` à partir de
    # `savoirs_votes`. Ne pas la remapper ici.
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # RAG (méthodologie section 11, niveau de connaissance "savoirs endogènes") :
    # embedding du contenu du savoir (culture+probleme+pratique+resultat concaténés),
    # calculé à la création par app/services/embeddings.py. Nullable : les lignes
    # créées avant cette migration, ou si l'appel d'embedding échoue, restent
    # exploitables sans embedding — juste absentes des résultats de recherche RAG.
    embedding: Mapped[list[float] | None] = mapped_column(Vector(EMBEDDING_DIM), nullable=True)
    # Médias (TÂCHE 2, Supabase Storage bucket "savoirs-endogenes-media") — URLs
    # publiques renvoyées après upload, voir services/storage_service.py et
    # routers/savoirs.py::ajouter_media_savoir. Nullable : un savoir texte seul reste
    # valide sans aucun média.
    photo_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    audio_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    video_url: Mapped[str | None] = mapped_column(Text, nullable=True)


class SavoirVote(Base):
    __tablename__ = "savoirs_votes"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    savoir_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("savoirs_endogenes.id"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    valeur: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ReferenceInstitutionnelle(Base):
    """Fragment d'un document institutionnel (FAO/ISRA/DAPSA) — méthodologie section
    9/11, corpus RAG n°2. Remplace la string REFERENCES_METHODOLOGIQUES codée en dur
    dans AIChatPage.tsx. Peuplée uniquement par ingestion backend (scripts/), jamais
    par le frontend — voir la politique RLS dans supabase/migrations/002_rag.sql."""

    __tablename__ = "references_institutionnelles"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_source: Mapped[str] = mapped_column(Text, nullable=False)
    document_titre: Mapped[str | None] = mapped_column(Text, nullable=True)
    document_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    organisme: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Zone géographique du document (4e revue, migration 009) — le corpus couvre des
    # documents hors Sénégal (RECA Niger, ICRISAT Afrique...) ; affiché dans la source
    # citée quand != Sénégal, voir _formater_references dans routers/agribot.py.
    zone: Mapped[str | None] = mapped_column(Text, nullable=True)
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    contenu: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float] | None] = mapped_column(Vector(EMBEDDING_DIM), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Conversation(Base):
    """Regroupement des messages AgriBot en discussions distinctes (2026-10-01, étape 1/2
    : mémoire multi-tours d'abord — voir routers/agribot.py::post_repondre —, panneau
    d'historique ensuite). `titre` par défaut généré depuis le début du 1er message."""

    __tablename__ = "conversations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    titre: Mapped[str] = mapped_column(Text, nullable=False, default="Nouvelle conversation")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class MessageAgriBot(Base):
    """Historique de conversation AgriBot (refonte 2026-09-24, étendu 2026-10-01) —
    question et réponse persistées en 2 lignes séparées (role user/assistant), pour
    donner un vrai historique court au prompt système (voir services/agribot_contexte.py)
    au lieu de repartir de zéro à chaque message. `intention`/`sources`/`videos`
    uniquement renseignés sur les lignes assistant. `conversation_id` regroupe les
    messages d'une même discussion — nullable pour rester compatible avec les lignes
    écrites avant cette colonne (migration 007, sans conversation_id)."""

    __tablename__ = "messages_agribot"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    conversation_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("conversations.id"), nullable=True)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    contenu: Mapped[str] = mapped_column(Text, nullable=False)
    intention: Mapped[str | None] = mapped_column(Text, nullable=True)
    sources: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    videos: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    # fiabilite (migration 012, 2026-10-01) : nécessaire pour réafficher à l'identique
    # une ancienne conversation rouverte depuis le panneau d'historique — calculée à
    # chaque réponse mais jamais persistée avant cette colonne.
    fiabilite: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class RessourceVideo(Base):
    """Vidéos Access Agriculture en wolof/français (4e revue AgriBot, 2026-09-25) —
    catalogue fourni par l'utilisateur (supabase/migrations/008_ressources_video.sql),
    peuplée une fois par script, jamais par le backend à l'exécution. `theme`/`cultures`
    sont utilisés par agribot_videos.py pour un matching par mots-clés déterministe
    (pas d'embedding : 91 lignes, un simple index texte suffit)."""

    __tablename__ = "ressources_video"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    titre: Mapped[str] = mapped_column(Text, nullable=False)
    titre_fr: Mapped[str | None] = mapped_column(Text, nullable=True)
    theme: Mapped[str] = mapped_column(Text, nullable=False)
    cultures: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    langue: Mapped[str] = mapped_column(Text, nullable=False)
    url: Mapped[str] = mapped_column(Text, nullable=False)
    url_fr: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(Text, nullable=False)
    licence: Mapped[str | None] = mapped_column(Text, nullable=True)


class SavoirAvecScore(Base):
    """Mappe la vue en lecture seule `savoirs_avec_score` (savoirs_endogenes + score agrégé
    des votes). Ne jamais insérer/mettre à jour via ce modèle : la vue n'est pas éditable
    telle quelle (colonne `score` calculée par agrégation)."""

    __tablename__ = "savoirs_avec_score"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    culture: Mapped[str | None] = mapped_column(Text, nullable=True)
    zone_geo: Mapped[str | None] = mapped_column(Text, nullable=True)
    saison: Mapped[str | None] = mapped_column(Text, nullable=True)
    probleme: Mapped[str | None] = mapped_column(Text, nullable=True)
    pratique: Mapped[str | None] = mapped_column(Text, nullable=True)
    resultat: Mapped[str | None] = mapped_column(Text, nullable=True)
    statut_validation: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    score: Mapped[int] = mapped_column(Integer)
