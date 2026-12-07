from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[2]
REPOSITORY_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    """Environment-backed paths and process settings for the backend."""

    model_config = SettingsConfigDict(
        env_prefix="TEDWISE_",
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    catalog_path: Path = REPOSITORY_ROOT / "data/processed/ted_talks_processed.csv"
    thumbnail_mapping_path: Path = REPOSITORY_ROOT / "data/ted_talk_thumbnails.v1.csv"
    manifest_path: Path = BACKEND_DIR / "artifacts/tfidf-catalog-manifest.v2.json"
    vectorizer_path: Path = REPOSITORY_ROOT / "models/tfidf_vectorizer.pkl"
    tfidf_matrix_path: Path = REPOSITORY_ROOT / "data/processed/features/tfidf_matrix.npz"
    similarity_matrix_path: Path = REPOSITORY_ROOT / "data/processed/features/tfidf_similarity.npy"
    database_url: SecretStr | None = None
    cors_origins: list[str] = Field(default_factory=list)
    log_level: str = "INFO"


settings = Settings()
