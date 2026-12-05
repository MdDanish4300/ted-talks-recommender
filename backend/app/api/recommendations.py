"""FastAPI endpoints for the production TF-IDF recommendation service."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.dependencies import get_database_session, get_recommendation_service
from app.api.talks import _talk_summary, _topics_by_talk
from app.models import Talk
from app.schemas.recommendations import (
    InterestRecommendationRequest,
    RecommendationItem,
    RecommendationResponse,
)
from app.services.catalog_import import normalize_topic_name
from app.services.recommendations import (
    DEFAULT_RECOMMENDATION_LIMIT,
    INTEREST_LABEL_TO_TERM,
    InvalidInterestError,
    InvalidRecommendationLimitError,
    RecommendationArtifactError,
    RecommendationService,
    UnknownTalkIdError,
    normalize_interest_label,
)


router = APIRouter(tags=["recommendations"])


def _load_ranked_talks(
    session: Session,
    ranked,
    *,
    source_talk_id: str | None = None,
) -> tuple[dict[str, Talk], dict[str, list[str]]]:
    ranked_ids = [item.talk_id for item in ranked]
    if len(set(ranked_ids)) != len(ranked_ids):
        raise HTTPException(status_code=503, detail="Recommendation results are unavailable")
    requested_ids = list(dict.fromkeys(([source_talk_id] if source_talk_id else []) + ranked_ids))
    if not requested_ids:
        return {}, {}
    records = session.scalars(select(Talk).where(Talk.id.in_(requested_ids))).all()
    talks_by_id = {talk.id: talk for talk in records}
    if source_talk_id is not None and source_talk_id not in talks_by_id:
        raise HTTPException(status_code=404, detail="Talk not found")
    if any(talk_id not in talks_by_id for talk_id in ranked_ids):
        raise HTTPException(status_code=503, detail="Recommendation catalog is temporarily unavailable")
    return talks_by_id, _topics_by_talk(session, requested_ids)


def _talk_item(
    talk: Talk,
    topics: list[str],
    score: float,
    reason: str,
    matched_topics: list[str],
) -> RecommendationItem:
    return RecommendationItem(
        talk=_talk_summary(talk, topics),
        score=score,
        reason=reason,
        matched_topics=matched_topics,
    )


def _interest_matched_topics(topics: list[str], interests: list[str]) -> list[str]:
    interest_keys: set[str] = set()
    for value in interests:
        label = normalize_interest_label(value)
        term = INTEREST_LABEL_TO_TERM.get(label)
        if term:
            interest_keys.add(normalize_topic_name(label))
            interest_keys.add(normalize_topic_name(term))
    return [topic for topic in topics if normalize_topic_name(topic) in interest_keys]


@router.get(
    "/api/v1/talks/{talk_id}/recommendations",
    response_model=RecommendationResponse,
)
def recommend_similar_talks(
    talk_id: Annotated[str, Path(min_length=1, max_length=250)],
    limit: Annotated[int, Query(ge=1, le=50)] = DEFAULT_RECOMMENDATION_LIMIT,
    session: Session = Depends(get_database_session),
    recommender: RecommendationService = Depends(get_recommendation_service),
) -> RecommendationResponse:
    try:
        ranked = recommender.similar_talks(talk_id, limit=limit)
    except UnknownTalkIdError as exc:
        raise HTTPException(status_code=404, detail="Talk not found") from exc
    except InvalidRecommendationLimitError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RecommendationArtifactError as exc:
        raise HTTPException(status_code=503, detail="Recommendation service is temporarily unavailable") from exc

    talks_by_id, topics_by_talk = _load_ranked_talks(session, ranked, source_talk_id=talk_id)
    source = talks_by_id[talk_id]
    source_topic_keys = {normalize_topic_name(topic) for topic in topics_by_talk.get(talk_id, [])}
    items: list[RecommendationItem] = []
    for result in ranked:
        topics = topics_by_talk.get(result.talk_id, [])
        matched = [topic for topic in topics if normalize_topic_name(topic) in source_topic_keys]
        reason = (
            f"Shares topics with “{source.title}”; ranked using TF-IDF cosine similarity."
            if matched
            else f"Ranked using TF-IDF cosine similarity to “{source.title}”."
        )
        items.append(_talk_item(talks_by_id[result.talk_id], topics, result.score, reason, matched))
    return RecommendationResponse(strategy="tfidf", items=items, total=len(items))


@router.post(
    "/api/v1/recommendations/interests",
    response_model=RecommendationResponse,
)
def recommend_by_interests(
    payload: InterestRecommendationRequest,
    session: Session = Depends(get_database_session),
    recommender: RecommendationService = Depends(get_recommendation_service),
) -> RecommendationResponse:
    try:
        ranked = recommender.interest_talks(payload.interests, limit=payload.limit)
    except InvalidInterestError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except InvalidRecommendationLimitError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RecommendationArtifactError as exc:
        raise HTTPException(status_code=503, detail="Recommendation service is temporarily unavailable") from exc

    talks_by_id, topics_by_talk = _load_ranked_talks(session, ranked)
    items: list[RecommendationItem] = []
    for result in ranked:
        topics = topics_by_talk.get(result.talk_id, [])
        matched = _interest_matched_topics(topics, payload.interests)
        reason = (
            "Matches selected interests in " + ", ".join(matched) + "; ranked using TF-IDF content similarity."
            if matched
            else "Ranked using TF-IDF content similarity to your selected interests."
        )
        items.append(_talk_item(talks_by_id[result.talk_id], topics, result.score, reason, matched))
    return RecommendationResponse(strategy="tfidf", items=items, total=len(items))
