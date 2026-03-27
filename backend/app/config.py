import json
import re
import secrets

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # API Versioning
    API_V1_STR: str = "/api/v1"

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/verselab_db"

    # JWT
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # CORS — in dev, allow any localhost port via regex (Vite picks a free port).
    # In prod, set CORS_ORIGINS to explicit origins (comma-separated or JSON array).
    CORS_ORIGINS: list[str] = []
    CORS_ORIGIN_REGEX: str = r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v: str | list[str]) -> list[str]:
        if isinstance(v, list):
            return v
        if not v or not v.strip():
            return []
        v = v.strip()
        if v.startswith("["):
            return json.loads(v)
        return [origin.strip() for origin in v.split(",") if origin.strip()]

    # Rate limiting
    RATE_LIMIT_DEFAULT: str = "60/minute"
    RATE_LIMIT_AUTH: str = "10/minute"

    # File upload
    MAX_UPLOAD_SIZE_MB: int = 50

    # Password policy
    MIN_PASSWORD_LENGTH: int = 12

    @field_validator("SECRET_KEY", mode="before")
    @classmethod
    def validate_secret_key(cls, v: str) -> str:
        insecure = {"", "change-me-in-production", "dev-secret-key-not-for-production", "dev-secret-key"}
        if v in insecure:
            generated = secrets.token_urlsafe(64)
            import warnings
            warnings.warn(
                "SECRET_KEY is not set or insecure — generated a random key. "
                "Set SECRET_KEY in .env for persistent sessions across restarts.",
                stacklevel=1,
            )
            return generated
        if len(v) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters")
        return v


def validate_password(password: str, min_length: int = 12) -> str | None:
    """Return error message if password doesn't meet complexity requirements, else None."""
    if len(password) < min_length:
        return f"Password must be at least {min_length} characters"
    if not re.search(r"[A-Z]", password):
        return "Password must contain at least one uppercase letter"
    if not re.search(r"[a-z]", password):
        return "Password must contain at least one lowercase letter"
    if not re.search(r"\d", password):
        return "Password must contain at least one digit"
    return None


settings = Settings()
