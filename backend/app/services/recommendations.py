"""Pure TF-IDF recommendation ranking over validated runtime artifacts."""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass
from types import MappingProxyType
from typing import Sequence

import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from app.runtime import RuntimeResources


DEFAULT_RECOMMENDATION_LIMIT = 5
MAX_RECOMMENDATION_LIMIT = 50
MAX_INTEREST_COUNT = 20

# UI labels are explicit, stable API inputs. Values are terms in the combined_text
# corpus used to fit the approved full-catalog TF-IDF vectorizer.
INTEREST_LABEL_TO_TERM = MappingProxyType(
    {
        "artificial intelligence": "ai",
        "technology": "technology",
        "psychology": "psychology",
        "education": "education",
        "science": "science",
        "business": "business",
        "creativity": "creativity",
        "leadership": "leadership",
        "health": "health",
        "communication": "communication",
        "environment": "environment",
        "personal growth": "personal growth",
        "philosophy": "philosophy",
        "innovation": "innovation",
    }
)


class RecommendationError(Exception):
    """Base error for invalid recommendation requests or runtime assets."""


class RecommendationArtifactError(RecommendationError):
    """Loaded recommendation resources do not align with the pinned catalog."""


class UnknownTalkIdError(RecommendationError, LookupError):
    """The requested public TED Talk slug is absent from the pinned catalog."""


class InvalidRecommendationLimitError(RecommendationError, ValueError):
    """The requested number of results is outside the supported range."""


class InvalidInterestError(RecommendationError, ValueError):
    """An interest value is malformed or not one of the supported UI labels."""


@dataclass(frozen=True, slots=True)
class RankedTalk:
    talk_id: str
    score: float


def normalize_interest_label(value: str) -> str:
    """Normalize casing and whitespace while retaining a strict supported label set."""

    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


class RecommendationService:
    """Rank catalog IDs using already-loaded, manifest-validated TF-IDF assets."""

    def __init__(self, resources: RuntimeResources) -> None:
        catalog_ids = tuple(resources.catalog.ordered_talk_ids)
        manifest_ids = tuple(resources.artifacts.manifest.talk_ids)
        if not catalog_ids or catalog_ids != manifest_ids or len(set(manifest_ids)) != len(manifest_ids):
            raise RecommendationArtifactError("Catalog IDs do not match the pinned manifest order")
        if getattr(resources.artifacts.manifest, "strategy", "tfidf") != "tfidf":
            raise RecommendationArtifactError("Production recommendation strategy must be TF-IDF")

        talk_count = len(manifest_ids)
        similarity = resources.artifacts.similarity_matrix
        tfidf_matrix = resources.artifacts.tfidf_matrix
        expected_features = resources.artifacts.manifest.feature_count
        vectorizer = resources.artifacts.vectorizer
        if getattr(similarity, "shape", None) != (talk_count, talk_count):
            raise RecommendationArtifactError("TF-IDF similarity matrix dimensions do not match manifest rows")
        matrix_shape = getattr(tfidf_matrix, "shape", None)
        if matrix_shape is None or matrix_shape[0] != talk_count:
            raise RecommendationArtifactError("TF-IDF feature matrix row count does not match manifest")
        if matrix_shape[1] != expected_features:
            raise RecommendationArtifactError("TF-IDF feature count does not match the pinned manifest")
        if vectorizer is None:
            raise RecommendationArtifactError("Validated full-catalog TF-IDF vectorizer is unavailable")

        self._resources = resources
        self._id_to_row = MappingProxyType({talk_id: row for row, talk_id in enumerate(manifest_ids)})

    @staticmethod
    def _validate_limit(limit: int) -> None:
        if isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= MAX_RECOMMENDATION_LIMIT:
            raise InvalidRecommendationLimitError(
                f"limit must be an integer from 1 to {MAX_RECOMMENDATION_LIMIT}"
            )

    @staticmethod
    def _rank(scores: np.ndarray, talk_ids: tuple[str, ...], limit: int, exclude_row: int | None = None) -> tuple[RankedTalk, ...]:
        values = np.asarray(scores, dtype=np.float64).reshape(-1)
        if values.size != len(talk_ids):
            raise RecommendationArtifactError("Recommendation score count does not match catalog rows")
        if not np.isfinite(values).all():
            raise RecommendationArtifactError("Recommendation scores contain non-finite values")

        rows = np.arange(len(talk_ids), dtype=np.int64)
        if exclude_row is not None:
            rows = rows[rows != exclude_row]
        # np.lexsort uses the final key as primary: descending score, then original row.
        ranked_rows = rows[np.lexsort((rows, -values[rows]))][:limit]
        return tuple(RankedTalk(talk_id=talk_ids[row], score=float(values[row])) for row in ranked_rows)

    def similar_talks(self, talk_id: str, limit: int = DEFAULT_RECOMMENDATION_LIMIT) -> tuple[RankedTalk, ...]:
        """Return the closest talks by precomputed pure TF-IDF cosine similarity."""

        self._validate_limit(limit)
        if not isinstance(talk_id, str) or talk_id not in self._id_to_row:
            raise UnknownTalkIdError("Unknown TED Talk ID")
        row = self._id_to_row[talk_id]
        scores = np.asarray(self._resources.artifacts.similarity_matrix[row]).reshape(-1)
        return self._rank(scores, tuple(self._id_to_row), limit, exclude_row=row)

    def interest_talks(
        self,
        interests: Sequence[str],
        limit: int = DEFAULT_RECOMMENDATION_LIMIT,
    ) -> tuple[RankedTalk, ...]:
        """Transform supported UI interests and rank rows against the full-catalog TF-IDF matrix."""

        self._validate_limit(limit)
        if isinstance(interests, (str, bytes)):
            raise InvalidInterestError("interests must be a sequence of interest labels")
        try:
            supplied = list(interests)
        except TypeError as exc:
            raise InvalidInterestError("interests must be a sequence of interest labels") from exc
        if len(supplied) > MAX_INTEREST_COUNT:
            raise InvalidInterestError(f"at most {MAX_INTEREST_COUNT} interests may be selected")
        if not supplied:
            return ()

        labels: list[str] = []
        unknown: list[str] = []
        for value in supplied:
            if not isinstance(value, str):
                raise InvalidInterestError("each interest must be a string label")
            normalized = normalize_interest_label(value)
            if not normalized:
                raise InvalidInterestError("interest labels must not be blank")
            if normalized not in INTEREST_LABEL_TO_TERM:
                unknown.append(value)
            elif normalized not in labels:
                labels.append(normalized)
        if unknown:
            raise InvalidInterestError("unsupported interest label(s): " + ", ".join(unknown))
        if not labels:
            return ()

        query_text = " ".join(INTEREST_LABEL_TO_TERM[label] for label in labels)
        vectorizer = self._resources.artifacts.vectorizer
        query_vector = vectorizer.transform([query_text])
        expected_features = self._resources.artifacts.manifest.feature_count
        if getattr(query_vector, "shape", None) != (1, expected_features):
            raise RecommendationArtifactError("Interest query vector has an incompatible feature dimension")
        if getattr(query_vector, "nnz", None) == 0:
            return ()
        if getattr(query_vector, "nnz", None) is None and not np.any(query_vector):
            return ()

        scores = cosine_similarity(query_vector, self._resources.artifacts.tfidf_matrix).reshape(-1)
        talk_ids = tuple(self._id_to_row)
        return self._rank(scores, talk_ids, limit)
