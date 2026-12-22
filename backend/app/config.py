from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All settings come from environment variables or backend/.env (see .env.example)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # SQLite file by default, so it runs with nothing to install. Use PostgreSQL when deployed:
    #   DATABASE_URL=postgresql+psycopg://user:password@host/recook
    database_url: str = "sqlite:///./recook.db"
    jwt_secret: str = "dev-only-secret-change-me-in-production-0123456789"
    jwt_days: int = 7
    cors_origins: str = "http://localhost:3001,http://localhost:5173"

    # Barcode lookup: Open Food Facts. Set to false to work fully offline.
    openfoodfacts_enabled: bool = True
    openfoodfacts_url: str = "https://world.openfoodfacts.org/api/v2/product"

    # LLM for recipe generation. Any OpenAI-compatible provider works —
    # Gemini first, then Groq / OpenRouter / Ollama. Empty base URL or model = built-in templates.
    llm_base_url: str = ""
    llm_api_key: str = ""
    llm_model: str = ""
    llm_timeout: float = 30


@lru_cache
def get_settings() -> Settings:
    return Settings()
