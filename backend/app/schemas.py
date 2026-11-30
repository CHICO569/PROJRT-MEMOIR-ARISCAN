import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class AgriBotChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


class AgriBotRepondreRequest(BaseModel):
    """Entrée de POST /api/agribot/repondre — endpoint orchestré (refonte 2026-09-24) :
    classification d'intention + contexte étiqueté (parcelle/scientifique/savoir
    local) + garde-fou anti-hallucination, distinct de POST /api/agribot/chat qui
    reste un proxy Mistral générique (utilisé par KnowledgePage.tsx/
    AdminDashboardPage.tsx pour des générations JSON sans rapport)."""

    question: str = Field(min_length=1, max_length=1000)
    user_id: uuid.UUID | None = None
    langue: Literal["fr", "wo"] = "fr"
    # Diagnostic de LA session en cours (transmis par SoilAnalysisFlow.tsx via
    # navigate state) — prioritaire sur la requête SQL [DONNÉES_PARCELLE] : couvre le
    # cas Mode Démo/sans compte où l'analyse n'est jamais persistée en base (voir
    # SoilAnalysisFlow.tsx::persistanceActive).
    resume_session: str | None = None
    # Optionnel (revue 2026-09-24, 4e passe) : si fourni, force la parcelle utilisée
    # pour [DONNÉES_PARCELLE] au lieu de "la dernière analysée" — prépare un futur
    # sélecteur multi-parcelles côté frontend (pas encore construit aujourd'hui).
    parcelle_id: uuid.UUID | None = None
    # Mémoire multi-tours (2026-10-01) : si fourni, charge l'historique récent de CETTE
    # conversation pour qu'AgriBot comprenne "et pour le piment ?" sans tout répéter.
    # Omis -> une nouvelle conversation est créée (son id est renvoyé dans la réponse,
    # à renvoyer sur les messages suivants de la même discussion).
    conversation_id: uuid.UUID | None = None


class AgriBotChatRequest(BaseModel):
    """Entrée de POST /api/agribot/chat — proxy serveur pour la génération Mistral
    (voir services/mistral_chat.py). Le frontend construit toujours le prompt lui-même
    (system prompt AgriBot, contexte RAG déjà récupéré via GET /api/agribot/contexte,
    résumé diagnostic) : cet endpoint ne fait que transmettre à Mistral sans jamais
    exposer MISTRAL_API_KEY au navigateur."""

    messages: list[AgriBotChatMessage]
    json_object: bool = False


class ParcelleCreate(BaseModel):
    nom: str
    lat: float
    lon: float
    surface_m2: float
    # TODO: à remplacer par l'utilisateur authentifié (JWT Supabase décodé) une fois
    # l'auth branchée côté backend — pour l'instant fourni explicitement par l'appelant.
    user_id: uuid.UUID


class ParcelleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    nom: str
    lat: float
    lon: float
    surface_m2: float
    created_at: datetime


class ZoneHomogeneCreate(BaseModel):
    """Zone homogène d'une parcelle (méthodologie section 6). Pour une petite parcelle
    (< 1ha, section 6.1) une seule zone suffit — numero_zone=1, point de mesure =
    coordonnées de la parcelle elle-même. Le zonage multi-zones réel (drone/IA,
    section 6.2) n'est pas encore implémenté (Agent Drone/IA toujours un stub, voir
    agents/drone_ia_agent.py) ; cet endpoint sert donc aujourd'hui uniquement au cas
    mono-zone."""

    parcelle_id: uuid.UUID
    numero_zone: int = 1
    point_mesure_lat: float | None = None
    point_mesure_lon: float | None = None


class ZoneHomogeneRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    parcelle_id: uuid.UUID
    numero_zone: int
    point_mesure_lat: float | None
    point_mesure_lon: float | None
    created_at: datetime


class SavoirAvecScoreRead(BaseModel):
    """Lecture d'un savoir endogène avec son score de validation communautaire agrégé
    (colonne calculée par la vue savoirs_avec_score, jamais stockée)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID | None
    culture: str | None
    zone_geo: str | None
    saison: str | None
    probleme: str | None
    pratique: str | None
    resultat: str | None
    statut_validation: str
    created_at: datetime
    score: int


class TestPedologiqueInput(BaseModel):
    """Résultats d'un test pédologique manuel de terrain (méthodologie section 3.7)."""

    texture_manuelle: Literal["sableux", "limoneux", "argileux", "sablo-argileux"]
    sedimentation_pct: float | None = None
    infiltration_mm_h: float | None = None
    ressuyage: Literal["rapide", "moyen", "lent"] | None = None
    couleur_sol: str | None = None


class CapteurMesuresInput(BaseModel):
    """Mesures déjà lues sur le capteur 8-en-1 (méthodologie section 3.6). Pas de
    contrainte de plage ici (min/max) : une valeur aberrante doit être acceptée par
    le schéma et signalée par l'Agent Capteur lui-même (voir capteur_agent.py),
    plutôt que rejetée à la validation avec une erreur 422 générique."""

    ph: float | None = None
    humidite_pct: float | None = None
    temperature_c: float | None = None
    azote_mg_kg: float | None = None
    phosphore_mg_kg: float | None = None
    potassium_mg_kg: float | None = None
    conductivite_electrique_ms_cm: float | None = None
    luminosite_lux: float | None = None


class EspeceObservee(BaseModel):
    """Une espèce bio-indicatrice repérée sur une photo par le modèle BioCLIP
    (POST /api/ia/espece) : meilleure espèce + sa probabilité."""

    espece: str
    confiance: float = Field(ge=0, le=1)
    # "ia" : l'utilisateur a confirmé la 1re proposition du modèle (confiance = probabilité
    # du modèle). "corrigee" : il a choisi une autre espèce ; le backend impose alors une
    # confiance fixe (voir drone_ia_agent.CONFIANCE_ESPECE_CORRIGEE), quelle que soit la
    # valeur envoyée.
    source: Literal["ia", "corrigee"] = "ia"


class FusionDiagnosticRequest(BaseModel):
    """Entrée de POST /api/diagnostic/fusion : coordonnées pour l'Agent SoilGrids +
    résultats du test pédologique manuel pour l'Agent Pédologique + mesures capteur
    optionnelles pour l'Agent Capteur (3e source, n'influence pas la texture mais
    apparaît dans sources_utilisees et contexte_secondaire — voir fusion_agent.py)."""

    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    # Optionnel (parcours "grande surface") : le test pédologique manuel vient APRÈS une
    # première fusion SoilGrids + photos + capteur, pour affiner le résultat.
    test_pedologique: TestPedologiqueInput | None = None
    mesures_capteur: CapteurMesuresInput | None = None
    # Espèces repérées sur les photos (une entrée par photo confirmée par l'utilisateur),
    # seule entrée de l'Agent Drone/IA dans la fusion (parcours petite et grande surface).
    especes_observees: list[EspeceObservee] | None = None
    # Optionnel : si fourni, le résultat est persisté dans la table `diagnostics`
    # (colonne zone_id, clé étrangère vers zones_homogenes). Omis -> comportement
    # inchangé, aucune écriture DB (voir database.obtenir_session).
    zone_id: uuid.UUID | None = None
    # Diagnostic initial créé à l'ouverture de l'analyse (POST /api/analyse/initialiser) :
    # la fusion le COMPLÈTE au lieu d'en insérer un second.
    diagnostic_id: uuid.UUID | None = None


class SavoirEndogeneCreate(BaseModel):
    """Formulaire de collecte d'un savoir endogène (méthodologie section 10.1)."""

    culture: str | None = None
    zone_geo: str | None = None
    saison: str | None = None
    probleme: str | None = None
    pratique: str | None = None
    resultat: str | None = None
    # TODO: à remplacer par l'utilisateur authentifié une fois l'auth branchée
    # côté backend — cf. le même TODO sur ParcelleCreate.user_id ci-dessus.
    user_id: uuid.UUID | None = None


class SavoirEndogeneRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID | None
    culture: str | None
    zone_geo: str | None
    saison: str | None
    probleme: str | None
    pratique: str | None
    resultat: str | None
    statut_validation: str
    created_at: datetime


class SavoirVoteCreate(BaseModel):
    """Vote de validation communautaire sur un savoir endogène (méthodologie section
    10.3). valeur : 1 (utile/confirmé) ou -1 (pas utile/à revoir) — la contrainte
    check(-1,1) existe déjà côté DB (supabase/schema.sql), revalidée ici pour un
    message d'erreur clair côté client plutôt qu'une 500/409 générique."""

    savoir_id: uuid.UUID
    user_id: uuid.UUID
    valeur: Literal[-1, 1]


class SavoirVoteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    savoir_id: uuid.UUID
    user_id: uuid.UUID
    valeur: int
    created_at: datetime


class TracabiliteITKRead(BaseModel):
    """Lecture d'une ligne de traçabilité persistée (méthodologie section 14, TÂCHE
    3bis) — voir models.TracabiliteITK et routers/itk.py::_construire_tracabilite."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    itk_id: uuid.UUID
    champ: str
    valeur: str | None
    source: str | None
    agent_responsable: str
    regle_appliquee: str | None
    niveau_confiance: str | None
    created_at: datetime


class ITKRequest(BaseModel):
    """Entrée de POST /api/itk : diagnostic déjà fusionné (texture, pH, confiance) +
    contexte parcelle. `culture` optionnel : si omis, la culture la mieux notée par
    l'Agent Culture est choisie automatiquement."""

    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    surface_m2: float = Field(gt=0)
    saison: str
    texture_finale: str | None = None
    ph: float | None = None
    niveau_confiance_diagnostic: str = "faible"
    npk_disponible: dict | None = None
    efficience_irrigation: float = 0.9
    culture: str | None = None
    # Résumé de la fusion (sortie "fusion" de POST /api/diagnostic/fusion : regle_appliquee,
    # divergences, recommandation, ph) — optionnel, reporté dans la traçabilité de l'ITK.
    fusion_diagnostic: dict | None = None
    # Suggestion vidéo contextuelle par section ITK (2026-10-02) — voir
    # services/itk_videos.py. Défaut fr, cohérent avec le reste de l'app.
    langue: Literal["fr", "wo"] = "fr"
    # Optionnels : si les deux sont fournis, le résultat est persisté dans la table
    # `itk` (zone_id + diagnostic_id, toutes deux NOT NULL dans le schéma — voir
    # supabase/schema.sql). diagnostic_id est typiquement l'id retourné par un appel
    # préalable à POST /api/diagnostic/fusion avec le même zone_id.
    zone_id: uuid.UUID | None = None
    diagnostic_id: uuid.UUID | None = None
