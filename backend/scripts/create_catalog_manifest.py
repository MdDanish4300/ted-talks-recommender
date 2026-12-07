"""One-time, explicit creator for the pinned TF-IDF catalog manifest.

This script is never called by the FastAPI startup path and refuses to overwrite an
existing manifest. It reads the current CSV and artifacts without modifying them.
"""

import json
import hashlib
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from scipy.sparse import load_npz


BACKEND_DIR = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.services.catalog import fingerprint_ordered_ids, load_catalog  # noqa: E402


MANIFEST_PATH = BACKEND_DIR / "artifacts/tfidf-catalog-manifest.v1.json"
CATALOG_PATH = REPOSITORY_ROOT / "data/processed/ted_talks_processed.csv"
ARTIFACT_FILES = {
    "vectorizer": "models/tfidf_vectorizer.pkl",
    "tfidf_matrix": "data/processed/features/tfidf_matrix.npz",
    "similarity_matrix": "data/processed/features/tfidf_similarity.npy",
}
EXPECTED_FEATURE_COUNT = 10000
EXPECTED_SKLEARN_VERSION = "1.9.1"
EXPECTED_VECTOR_CONFIG = {
    "max_features": 10000,
    "stop_words": "english",
    "ngram_range": (1, 2),
    "min_df": 2,
    "max_df": 0.95,
}


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    if MANIFEST_PATH.exists():
        raise FileExistsError(f"Refusing to overwrite pinned manifest: {MANIFEST_PATH}")

    catalog = load_catalog(CATALOG_PATH)
    if len(catalog.talks) != 2550:
        raise ValueError(f"Expected 2550 catalog rows; found {len(catalog.talks)}")

    vectorizer_bytes = (REPOSITORY_ROOT / ARTIFACT_FILES["vectorizer"]).read_bytes()
    version_marker = b"_sklearn_version\x94\x8c\x051.9.1\x94"
    if version_marker not in vectorizer_bytes:
        raise ValueError("Full-catalog vectorizer does not record the approved scikit-learn version")

    features = load_npz(REPOSITORY_ROOT / ARTIFACT_FILES["tfidf_matrix"])
    similarities = np.load(
        REPOSITORY_ROOT / ARTIFACT_FILES["similarity_matrix"],
        mmap_mode="r",
        allow_pickle=False,
    )
    if features.shape != (len(catalog.talks), EXPECTED_FEATURE_COUNT):
        raise ValueError(f"Unexpected TF-IDF feature matrix dimensions: {features.shape}")
    if similarities.shape != (len(catalog.talks), len(catalog.talks)):
        raise ValueError(f"Unexpected similarity matrix dimensions: {similarities.shape}")

    manifest = {
        "schema_version": 1,
        "artifact_version": "tfidf-full-catalog-2550-v1",
        "strategy": "tfidf",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "catalog_row_count": len(catalog.talks),
        "feature_count": EXPECTED_FEATURE_COUNT,
        "fingerprint_scheme": "sha256-utf8-slug-plus-newline-per-row-v1",
        "ordered_talk_ids_sha256": fingerprint_ordered_ids(catalog.ordered_talk_ids),
        "source_csv_sha256": sha256_file(CATALOG_PATH),
        "sklearn_version": EXPECTED_SKLEARN_VERSION,
        "vectorizer_parameters": EXPECTED_VECTOR_CONFIG,
        "talk_ids": list(catalog.ordered_talk_ids),
        "artifacts": {
            name: {
                "path": relative_path,
                "sha256": sha256_file(REPOSITORY_ROOT / relative_path),
            }
            for name, relative_path in ARTIFACT_FILES.items()
        },
    }

    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    with MANIFEST_PATH.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(manifest, stream, indent=2, ensure_ascii=False)
        stream.write("\n")
    print(f"Created pinned manifest: {MANIFEST_PATH}")
    print(f"Rows: {manifest['catalog_row_count']}")
    print(f"Ordered IDs SHA-256: {manifest['ordered_talk_ids_sha256']}")


if __name__ == "__main__":
    main()
