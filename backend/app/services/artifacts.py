import hashlib
import logging
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import sklearn
from pydantic import BaseModel, ConfigDict, Field
from scipy.sparse import load_npz
from sklearn.feature_extraction.text import TfidfVectorizer

from app.core.config import Settings
from app.services.catalog import Catalog


logger = logging.getLogger(__name__)
EXPECTED_VECTOR_CONFIG = {
    "max_features": 10000,
    "stop_words": "english",
    "ngram_range": (1, 2),
    "min_df": 2,
    "max_df": 0.95,
}
SHA256_PATTERN = r"^[0-9a-f]{64}$"


class ArtifactEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str
    sha256: str = Field(pattern=SHA256_PATTERN)


class CatalogManifest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: int = Field(ge=1, le=1)
    artifact_version: str
    strategy: str = "tfidf"
    generated_at_utc: str
    catalog_row_count: int = Field(ge=1)
    feature_count: int = Field(ge=1)
    fingerprint_scheme: str
    ordered_talk_ids_sha256: str = Field(pattern=SHA256_PATTERN)
    source_csv_sha256: str = Field(pattern=SHA256_PATTERN)
    sklearn_version: str
    vectorizer_parameters: dict[str, Any]
    talk_ids: list[str]
    artifacts: dict[str, ArtifactEntry]


@dataclass(frozen=True, slots=True)
class LoadedArtifacts:
    manifest: CatalogManifest
    vectorizer: TfidfVectorizer
    tfidf_matrix: Any
    similarity_matrix: np.ndarray


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_manifest(path: Path) -> CatalogManifest:
    if not path.is_file():
        raise FileNotFoundError(f"Pinned catalog manifest not found: {path}")
    return CatalogManifest.model_validate_json(path.read_text(encoding="utf-8"))


def validate_manifest_catalog(manifest: CatalogManifest, catalog: Catalog, csv_path: Path) -> None:
    if manifest.catalog_row_count != len(catalog.talks):
        raise ValueError("Manifest catalog row count does not match the processed CSV")
    if manifest.talk_ids != list(catalog.ordered_talk_ids):
        raise ValueError("Processed CSV talk order does not match the pinned manifest")
    if manifest.ordered_talk_ids_sha256 != catalog.ordered_fingerprint:
        raise ValueError("Ordered talk ID fingerprint does not match the pinned manifest")
    if manifest.source_csv_sha256 != sha256_file(csv_path):
        raise ValueError("Processed CSV fingerprint does not match the pinned manifest")


def load_artifacts(settings: Settings, catalog: Catalog, mark_check=None) -> LoadedArtifacts:
    def mark(name: str, status: str = "ok") -> None:
        if mark_check is not None:
            mark_check(name, status)

    manifest = load_manifest(settings.manifest_path)
    validate_manifest_catalog(manifest, catalog, settings.catalog_path)
    if manifest.strategy != "tfidf":
        raise ValueError("Pinned production artifact strategy must be TF-IDF")
    if manifest.fingerprint_scheme != "sha256-utf8-slug-plus-newline-per-row-v1":
        raise ValueError("Unsupported ordered talk ID fingerprint scheme")
    mark("manifest")

    expected_names = {"vectorizer", "tfidf_matrix", "similarity_matrix"}
    if set(manifest.artifacts) != expected_names:
        raise ValueError("Manifest must identify the three approved full-catalog TF-IDF artifacts")

    paths = {
        "vectorizer": settings.vectorizer_path,
        "tfidf_matrix": settings.tfidf_matrix_path,
        "similarity_matrix": settings.similarity_matrix_path,
    }
    canonical_paths = manifest_artifact_paths()
    for name, path in paths.items():
        entry = manifest.artifacts[name]
        if entry.path != canonical_paths[name]:
            raise ValueError(f"Manifest path mismatch: {name}")
        if sha256_file(path) != entry.sha256:
            raise ValueError(f"Artifact fingerprint mismatch: {name}")

    if sklearn.__version__ != manifest.sklearn_version:
        raise RuntimeError(
            f"scikit-learn version mismatch: expected {manifest.sklearn_version}, found {sklearn.__version__}"
        )

    # This is a trusted, project-owned pickle. Never accept a user-uploaded pickle here.
    vectorizer = joblib.load(paths["vectorizer"])
    if not isinstance(vectorizer, TfidfVectorizer):
        raise TypeError("Saved full-catalog vectorizer is not a TfidfVectorizer")
    actual_params = vectorizer.get_params(deep=False)
    for name, expected in EXPECTED_VECTOR_CONFIG.items():
        actual = actual_params.get(name)
        manifest_value = manifest.vectorizer_parameters.get(name)
        if name == "ngram_range" and actual is not None:
            actual = tuple(actual)
            if manifest_value is not None:
                manifest_value = tuple(manifest_value)
        if actual != expected or manifest_value != expected:
            raise ValueError(f"TF-IDF vectorizer parameter mismatch: {name}")

    feature_count = len(vectorizer.vocabulary_)
    if feature_count != manifest.feature_count:
        raise ValueError("TF-IDF vectorizer feature count does not match manifest")

    sample = vectorizer.transform(["education creativity technology"])
    if sample.shape != (1, feature_count) or sample.nnz == 0:
        raise ValueError("Saved TF-IDF vectorizer failed the transform compatibility check")
    mark("vectorizer")

    tfidf_matrix = load_npz(paths["tfidf_matrix"])
    if tfidf_matrix.shape != (len(catalog.talks), feature_count):
        raise ValueError("TF-IDF feature matrix dimensions do not match catalog and vocabulary")
    if not np.isfinite(tfidf_matrix.data).all():
        raise ValueError("TF-IDF feature matrix contains non-finite values")
    mark("tfidf_matrix")

    similarity_matrix = np.load(paths["similarity_matrix"], mmap_mode="r", allow_pickle=False)
    expected_shape = (len(catalog.talks), len(catalog.talks))
    if similarity_matrix.shape != expected_shape:
        raise ValueError("TF-IDF similarity matrix dimensions do not match catalog row count")
    if not np.issubdtype(similarity_matrix.dtype, np.number):
        raise TypeError("TF-IDF similarity matrix must have a numeric dtype")
    if not np.isfinite(similarity_matrix).all():
        raise ValueError("TF-IDF similarity matrix contains non-finite values")
    mark("similarity_matrix")

    return LoadedArtifacts(
        manifest=manifest,
        vectorizer=vectorizer,
        tfidf_matrix=tfidf_matrix,
        similarity_matrix=similarity_matrix,
    )


def manifest_artifact_paths() -> dict[str, str]:
    """Canonical relative artifact paths recorded by the one-time manifest builder."""

    return {
        "vectorizer": "models/tfidf_vectorizer.pkl",
        "tfidf_matrix": "data/processed/features/tfidf_matrix.npz",
        "similarity_matrix": "data/processed/features/tfidf_similarity.npy",
    }
