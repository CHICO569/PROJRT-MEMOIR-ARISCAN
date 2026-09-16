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

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.frontend_origins.split(",") if origin.strip()]


settings = Settings()
