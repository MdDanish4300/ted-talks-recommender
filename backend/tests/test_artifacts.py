from pathlib import Path

from app.core.config import Settings
from app.services.artifacts import load_artifacts, load_manifest, validate_manifest_catalog
from app.services.catalog import load_catalog


REPOSITORY_ROOT = Path(__file__).resolve().parents[2]


def _production_artifact_settings() -> Settings:
    return Settings(
        catalog_path=REPOSITORY_ROOT / "data/processed/ted_talks_processed.csv",
        manifest_path=REPOSITORY_ROOT / "backend/artifacts/tfidf-catalog-manifest.v2.json",
        vectorizer_path=REPOSITORY_ROOT / "models/tfidf_vectorizer.pkl",
        tfidf_matrix_path=REPOSITORY_ROOT / "data/processed/features/tfidf_matrix.npz",
        similarity_matrix_path=REPOSITORY_ROOT / "data/processed/features/tfidf_similarity.npy",
    )


def test_default_manifest_path_uses_new_versioned_manifest():
    assert Settings().manifest_path.name == "tfidf-catalog-manifest.v2.json"


def test_versioned_manifest_validates_current_catalog_and_artifacts():
    settings = _production_artifact_settings()
    catalog = load_catalog(settings.catalog_path)
    manifest = load_manifest(settings.manifest_path)

    validate_manifest_catalog(manifest, catalog, settings.catalog_path)
    loaded = load_artifacts(settings, catalog)

    assert manifest.source_csv_sha256 == "4acb6a61714b56ecb3aaa79788523b4524fae3496b4a9022d557f5d046ba92ea"
    assert manifest.catalog_row_count == 2550
    assert manifest.talk_ids == list(catalog.ordered_talk_ids)
    assert loaded.manifest == manifest
