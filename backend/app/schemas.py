import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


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


class FusionDiagnosticRequest(BaseModel):
    """Entrée de POST /api/diagnostic/fusion : coordonnées pour l'Agent SoilGrids +
    résultats du test pédologique manuel pour l'Agent Pédologique + mesures capteur
    optionnelles pour l'Agent Capteur (3e source, n'influence pas la texture mais
    apparaît dans sources_utilisees et contexte_secondaire — voir fusion_agent.py)."""

    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    test_pedologique: TestPedologiqueInput
    mesures_capteur: CapteurMesuresInput | None = None
    # Agent Drone/IA = STUB (voir drone_ia_agent.py) : pas de vraie image à envoyer
    # pour l'instant. simuler_drone_ia déclenche la simulation ; drone_ia_graine fixe
    # le tirage aléatoire pour des tests reproductibles.
    simuler_drone_ia: bool = False
    drone_ia_graine: int | None = None
    # Optionnel : si fourni, le résultat est persisté dans la table `diagnostics`
    # (colonne zone_id, clé étrangère vers zones_homogenes). Omis -> comportement
    # inchangé, aucune écriture DB (voir database.obtenir_session).
    zone_id: uuid.UUID | None = None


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
    # Optionnels : si les deux sont fournis, le résultat est persisté dans la table
    # `itk` (zone_id + diagnostic_id, toutes deux NOT NULL dans le schéma — voir
    # supabase/schema.sql). diagnostic_id est typiquement l'id retourné par un appel
    # préalable à POST /api/diagnostic/fusion avec le même zone_id.
    zone_id: uuid.UUID | None = None
    diagnostic_id: uuid.UUID | None = None
