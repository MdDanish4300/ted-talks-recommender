from types import SimpleNamespace

import numpy as np
import pytest
from scipy.sparse import csr_matrix

from app.services.recommendations import (
    INTEREST_LABEL_TO_TERM,
    InvalidInterestError,
    InvalidRecommendationLimitError,
    RecommendationArtifactError,
    RecommendationService,
    UnknownTalkIdError,
    normalize_interest_label,
)


TALK_IDS = ("z_slug", "a_slug", "m_slug", "b_slug")
TFIDF_ROWS = csr_matrix(
    [
        [1.0, 0.0, 0.0],
        [0.8, 0.6, 0.0],
        [0.0, 1.0, 0.0],
        [0.8, 0.0, 0.6],
    ]
)


class FakeVectorizer:
    def __init__(self, zero_terms=()):
        self.inputs = []
        self.zero_terms = set(zero_terms)

    def transform(self, documents):
        self.inputs.extend(documents)
        vectors = []
        for document in documents:
            vector = np.zeros(3, dtype=np.float64)
            for term in document.split():
                if term in self.zero_terms:
                    continue
                if term == "ai":
                    vector[0] = 1.0
                elif term in {"education", "science"}:
                    vector[1] = 1.0
                elif term == "technology":
                    vector[2] = 1.0
            vectors.append(vector)
        return csr_matrix(vectors)


def _resources(similarity=None, tfidf_matrix=TFIDF_ROWS, manifest_ids=TALK_IDS, vectorizer=None):
    if similarity is None:
        similarity = np.array(
            [
                [1.0, 0.8, 0.8, 0.2],
                [0.8, 1.0, 0.1, 0.3],
                [0.8, 0.1, 1.0, 0.4],
                [0.2, 0.3, 0.4, 1.0],
            ],
            dtype=np.float64,
        )
    return SimpleNamespace(
        catalog=SimpleNamespace(ordered_talk_ids=TALK_IDS),
        artifacts=SimpleNamespace(
            manifest=SimpleNamespace(talk_ids=list(manifest_ids), feature_count=3, strategy="tfidf"),
            similarity_matrix=similarity,
            tfidf_matrix=tfidf_matrix,
            vectorizer=vectorizer or FakeVectorizer(),
        ),
    )


def test_similar_talk_maps_id_to_manifest_row_ranks_and_excludes_source():
    service = RecommendationService(_resources())

    results = service.similar_talks("z_slug", limit=2)

    assert [item.talk_id for item in results] == ["a_slug", "m_slug"]
    assert [item.score for item in results] == [0.8, 0.8]
    assert all(item.talk_id != "z_slug" for item in results)


def test_similar_talks_break_equal_scores_by_original_row():
    service = RecommendationService(_resources())

    results = service.similar_talks("z_slug", limit=3)

    assert [item.talk_id for item in results] == ["a_slug", "m_slug", "b_slug"]


def test_unknown_talk_id_is_rejected():
    service = RecommendationService(_resources())

    with pytest.raises(UnknownTalkIdError):
        service.similar_talks("missing_slug")


@pytest.mark.parametrize("limit", [0, -1, 51, True, 1.5, "5"])
def test_invalid_recommendation_limits_are_rejected(limit):
    service = RecommendationService(_resources())

    with pytest.raises(InvalidRecommendationLimitError):
        service.similar_talks("z_slug", limit=limit)


def test_matrix_dimensions_must_match_manifest_rows_and_features():
    with pytest.raises(RecommendationArtifactError, match="similarity matrix dimensions"):
        RecommendationService(_resources(similarity=np.zeros((3, 3))))
    with pytest.raises(RecommendationArtifactError, match="feature matrix row count"):
        RecommendationService(_resources(tfidf_matrix=csr_matrix(np.zeros((3, 3)))))
    with pytest.raises(RecommendationArtifactError, match="feature count"):
        RecommendationService(_resources(tfidf_matrix=csr_matrix(np.zeros((4, 2)))))


def test_catalog_order_must_match_manifest_order():
    resources = _resources(manifest_ids=tuple(reversed(TALK_IDS)))

    with pytest.raises(RecommendationArtifactError, match="manifest order"):
        RecommendationService(resources)


def test_interest_labels_map_to_explicit_tfidf_terms_and_rank():
    vectorizer = FakeVectorizer()
    service = RecommendationService(_resources(vectorizer=vectorizer))

    results = service.interest_talks(["  ARTIFICIAL   intelligence "], limit=4)

    assert vectorizer.inputs == ["ai"]
    assert INTEREST_LABEL_TO_TERM["artificial intelligence"] == "ai"
    assert [item.talk_id for item in results] == ["z_slug", "a_slug", "b_slug", "m_slug"]
    assert results[0].score > results[1].score == results[2].score


def test_interest_query_deduplicates_normalized_labels():
    vectorizer = FakeVectorizer()
    service = RecommendationService(_resources(vectorizer=vectorizer))

    service.interest_talks(["Education", " education ", "SCIENCE"])

    assert vectorizer.inputs == ["education science"]
    assert normalize_interest_label("  Personal   Growth ") == "personal growth"


def test_empty_interest_selection_returns_no_results_without_transform():
    vectorizer = FakeVectorizer()
    service = RecommendationService(_resources(vectorizer=vectorizer))

    assert service.interest_talks([]) == ()
    assert vectorizer.inputs == []


def test_unknown_or_malformed_interests_are_rejected():
    service = RecommendationService(_resources())

    with pytest.raises(InvalidInterestError, match="unsupported interest"):
        service.interest_talks(["Astrology"])
    with pytest.raises(InvalidInterestError, match="must not be blank"):
        service.interest_talks(["  "])
    with pytest.raises(InvalidInterestError, match="must be a string"):
        service.interest_talks([None])


def test_zero_query_vector_returns_no_recommendations():
    vectorizer = FakeVectorizer(zero_terms={"innovation"})
    service = RecommendationService(_resources(vectorizer=vectorizer))

    assert service.interest_talks(["Innovation"]) == ()


def test_interest_ranking_ties_are_deterministic_by_catalog_row():
    service = RecommendationService(_resources(vectorizer=FakeVectorizer()))

    results = service.interest_talks(["Artificial Intelligence"], limit=4)

    assert [item.talk_id for item in results] == ["z_slug", "a_slug", "b_slug", "m_slug"]
