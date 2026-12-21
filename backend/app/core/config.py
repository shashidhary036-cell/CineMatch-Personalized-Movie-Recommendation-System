from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env file."""

    app_name: str = "CineMatch API"
    app_version: str = "0.3.0"
    environment: str = "development"
    debug: bool = True

    host: str = "127.0.0.1"
    port: int = 8000
    api_v1_prefix: str = "/api/v1"

    database_url: str = "sqlite:///./data/cinematch.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cors_origin_regex: str = ""

    jwt_secret_key: str = "cinematch-local-dev-secret-key-2026-replace-in-prod-9f4c2a1b"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 1440

    # TMDB API Configuration (strictly backend-only)
    tmdb_api_key: str = ""
    tmdb_read_access_token: str = ""
    tmdb_base_url: str = "https://api.themoviedb.org/3"
    tmdb_image_base_url: str = "https://image.tmdb.org/t/p"
    tmdb_cache_ttl_hours: int = 24
    tmdb_request_timeout_seconds: float = 8.0

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def is_production(self) -> bool:
        """Return True when running in production environment."""
        return self.environment.strip().lower() == "production"

    @property
    def cors_origins_list(self) -> list[str]:
        """Return parsed list of allowed CORS origins without trailing slashes."""
        return [
            origin.strip().rstrip("/")
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]

    @property
    def resolved_database_url(self) -> str:
        """Normalize PostgreSQL URLs for psycopg v3 and resolve relative SQLite paths."""
        raw = self.database_url.strip()
        if raw.startswith("postgres://"):
            return "postgresql+psycopg://" + raw[len("postgres://") :]
        if raw.startswith("postgresql://"):
            return "postgresql+psycopg://" + raw[len("postgresql://") :]
        prefix = "sqlite:///./"
        if raw.startswith(prefix):
            relative_path = raw[len(prefix) :]
            absolute_path = (BACKEND_DIR / relative_path).resolve()
            return f"sqlite:///{absolute_path.as_posix()}"
        return raw

    @property
    def tmdb_is_configured(self) -> bool:
        """Return True when a real TMDB v3 API key or v4 Bearer token is configured."""
        def _is_real(val: str) -> bool:
            cleaned = val.strip()
            if not cleaned:
                return False
            lowered = cleaned.lower()
            return not (
                lowered.startswith("your_tmdb_")
                or lowered.startswith("change-me")
                or lowered in {"your_api_key", "replace_me"}
            )

        return _is_real(self.tmdb_api_key) or _is_real(self.tmdb_read_access_token)


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()


settings = get_settings()
