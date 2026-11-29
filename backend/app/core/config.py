"""Settings loaded from backend/.env via pydantic-settings.

Required: DATABASE_URL, JWT_SECRET. Everything else has a dev-friendly default.
The .env path is resolved from this file, so uvicorn and alembic find it regardless
of the current working directory.
"""
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",  # unknown keys in .env are ignored
    )

    DATABASE_URL: str
    JWT_SECRET: str = Field(min_length=32)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=1440, gt=0)

    # Comma-separated list of allowed browser origins.
    CORS_ORIGINS: str = "http://localhost:5173"
    # Base URL used to build the password-reset link.
    FRONTEND_URL: str = "http://localhost:5173"
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    # Live data: when true, the API refreshes OpenAQ data + the forecast every hour at :10.
    LIVE_MODE: bool = False
    # OpenAQ v3 key (read by ml.ingest.openaq_live; listed here for documentation).
    OPENAQ_API_KEY: str | None = None

    @field_validator("FRONTEND_URL")
    @classmethod
    def _strip_trailing_slash(cls, v: str) -> str:
        return v.rstrip("/")

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # values come from the environment


settings = get_settings()
