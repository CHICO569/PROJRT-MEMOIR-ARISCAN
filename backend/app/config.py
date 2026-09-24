from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration de l'application, chargée depuis les variables d'environnement / .env."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Optionnel : certaines routes (ex. /api/diagnostic/soilgrids, appel HTTP externe
    # pur) n'ont besoin d'aucune base de données. L'app doit donc pouvoir démarrer sans
    # DATABASE_URL — seules les routes qui en dépendent réellement échoueront (voir
    # database.py), pas le démarrage de l'app entière.
    database_url: str | None = None
    frontend_origins: str = "http://localhost:5173,http://localhost:3001"
    # Optionnel comme database_url : seules les routes RAG (agribot.py) en ont besoin,
    # le reste de l'app doit pouvoir démarrer sans. Mistral (pas Gemini) depuis le
    # 2026-09-16 — voir app/services/embeddings.py pour le pourquoi.
    mistral_api_key: str | None = None
    # Agent Drone/IA (TÂCHE 1) : id/chemin d'un modèle Hugging Face déjà fine-tuné sur
    # les 7 espèces bio-indicatrices (ex. "mon-org/agriscan-drone-vegetation" ou un
    # chemin local). Absent tant qu'aucun modèle n'existe -> mode dégradé explicite
    # (voir services/drone_inference_service.py), jamais de simulation aléatoire.
    hf_model_id: str | None = None
    # Supabase Storage (TÂCHE 2) : URL du projet + clé service_role (PAS l'anon key -
    # l'upload se fait côté serveur, en confiance, indépendamment des policies RLS
    # utilisateur). À récupérer dans Supabase Dashboard > Settings > API.
    supabase_url: str | None = None
    supabase_service_role_key: str | None = None

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.frontend_origins.split(",") if origin.strip()]


settings = Settings()
