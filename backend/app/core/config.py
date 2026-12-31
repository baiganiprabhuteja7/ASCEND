from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Application settings loaded from environment variables and backend/.env."""

    app_env: Literal["development", "test", "staging", "production"] = "development"
    app_name: str = "ASCEND API"
    app_version: str = "2.0.0-alpha"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    database_url: str = ""
    database_migration_url: str = ""
    db_use_null_pool: bool = True
    db_disable_prepared_statements: bool = True
    db_rls_role: str = "authenticated"

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    supabase_url: str = ""
    supabase_jwks_url: str = ""
    supabase_jwt_secret: str = ""
    supabase_jwt_audience: str = "authenticated"

    bff_shared_secret: str = ""

    model_config = SettingsConfigDict(
        env_file=BACKEND_ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("database_url", "database_migration_url", mode="before")
    @classmethod
    def normalize_postgres_driver(cls, value: object) -> str:
        raw = str(value or "").strip()
        if raw.startswith("postgres://"):
            return "postgresql+psycopg://" + raw[len("postgres://") :]
        if raw.startswith("postgresql://"):
            return "postgresql+psycopg://" + raw[len("postgresql://") :]
        return raw

    @field_validator("db_rls_role")
    @classmethod
    def validate_rls_role(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized.replace("_", "").isalnum():
            raise ValueError("DB_RLS_ROLE must be a valid SQL identifier")
        return normalized

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def resolved_jwks_url(self) -> str:
        if self.supabase_jwks_url.strip():
            return self.supabase_jwks_url.strip()
        if self.supabase_url.strip():
            return f"{self.supabase_url.strip().rstrip('/')}/auth/v1/.well-known/jwks.json"
        return ""

    @property
    def resolved_jwt_issuer(self) -> str:
        if self.supabase_url.strip():
            return f"{self.supabase_url.strip().rstrip('/')}/auth/v1"
        return ""

    @property
    def effective_migration_url(self) -> str:
        return self.database_migration_url.strip() or self.database_url.strip()


@lru_cache
def get_settings() -> Settings:
    return Settings()
