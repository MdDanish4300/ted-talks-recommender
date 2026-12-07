"""Database-backed catalog search and detail endpoints."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.api.dependencies import get_database_session
from app.core.config import settings
from app.models import Talk, TalkTopic, Topic
from app.schemas.catalog import CatalogFacetsResponse, TalkListResponse
from app.schemas.recommendations import TalkSummary
from app.services.catalog_import import normalize_topic_name
from app.services.thumbnails import thumbnail_for_ted_url


router = APIRouter(prefix="/api/v1/talks", tags=["talks"])
SortOption = Literal["relevant", "alphabetical", "shortest", "longest", "newest", "oldest"]


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _talk_summary(talk: Talk, topics: list[str]) -> TalkSummary:
    return TalkSummary(
        id=talk.id,
        title=talk.title,
        speaker=talk.speaker,
        description=talk.description,
        topics=topics,
        duration=talk.duration_minutes,
        year=talk.film_date.year,
        image=thumbnail_for_ted_url(talk.ted_url, settings.thumbnail_mapping_path),
        ted_url=talk.ted_url,
    )


def _topics_by_talk(session: Session, talk_ids: list[str]) -> dict[str, list[str]]:
    if not talk_ids:
        return {}
    rows = session.execute(
        select(TalkTopic.talk_id, Topic.name)
        .join(Topic, Topic.id == TalkTopic.topic_id)
        .where(TalkTopic.talk_id.in_(talk_ids))
        .order_by(TalkTopic.talk_id, Topic.name_key)
    ).all()
    result: dict[str, list[str]] = {talk_id: [] for talk_id in talk_ids}
    for talk_id, topic_name in rows:
        result[talk_id].append(topic_name)
    return result


@router.get("", response_model=TalkListResponse)
def list_talks(
    q: Annotated[str | None, Query(max_length=200)] = None,
    topic: Annotated[list[str] | None, Query(max_length=20)] = None,
    speaker: Annotated[str | None, Query(max_length=200)] = None,
    sort: SortOption = "relevant",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 12,
    session: Session = Depends(get_database_session),
) -> TalkListResponse:
    search = q.strip() if q is not None else None
    speaker_search = " ".join(speaker.split()) if speaker is not None else None
    if q is not None and not search:
        raise HTTPException(status_code=422, detail="q must contain a non-whitespace character")
    if speaker is not None and not speaker_search:
        raise HTTPException(status_code=422, detail="speaker must contain a non-whitespace character")

    topic_keys: list[str] = []
    if topic is not None:
        for value in topic:
            key = normalize_topic_name(value)
            if not key:
                raise HTTPException(status_code=422, detail="topic values must not be empty")
            if key not in topic_keys:
                topic_keys.append(key)

    filters = []
    if search:
        escaped = _escape_like(search)
        search_pattern = f"%{escaped}%"
        filters.append(
            Talk.title.ilike(search_pattern, escape="\\")
            | Talk.speaker.ilike(search_pattern, escape="\\")
            | Talk.description.ilike(search_pattern, escape="\\")
        )
    if speaker_search:
        normalized_speaker = func.regexp_replace(
            func.trim(Talk.speaker), "[[:space:]]+", " ", "g"
        )
        filters.append(normalized_speaker.ilike(_escape_like(speaker_search), escape="\\"))
    if topic_keys:
        matching_talk_ids = (
            select(TalkTopic.talk_id)
            .join(Topic, Topic.id == TalkTopic.topic_id)
            .where(Topic.name_key.in_(topic_keys))
        )
        filters.append(Talk.id.in_(matching_talk_ids))

    total = session.scalar(select(func.count()).select_from(Talk).where(*filters)) or 0
    statement = select(Talk).where(*filters)

    if sort == "alphabetical":
        statement = statement.order_by(func.lower(Talk.title), Talk.source_order)
    elif sort == "shortest":
        statement = statement.order_by(Talk.duration_minutes, Talk.source_order)
    elif sort == "longest":
        statement = statement.order_by(Talk.duration_minutes.desc(), Talk.source_order)
    elif sort == "newest":
        statement = statement.order_by(Talk.film_date.desc(), Talk.source_order)
    elif sort == "oldest":
        statement = statement.order_by(Talk.film_date.asc(), Talk.source_order)
    elif search:
        exact_title = Talk.title.ilike(_escape_like(search), escape="\\")
        title_prefix = Talk.title.ilike(f"{_escape_like(search)}%", escape="\\")
        speaker_prefix = Talk.speaker.ilike(f"{_escape_like(search)}%", escape="\\")
        statement = statement.order_by(
            case((exact_title, 0), (title_prefix, 1), (speaker_prefix, 2), else_=3),
            Talk.source_order,
        )
    else:
        # Default ordering preserves the original dataset / TF-IDF matrix row order.
        statement = statement.order_by(Talk.source_order)

    talks = session.scalars(statement.offset((page - 1) * page_size).limit(page_size)).all()
    topics_by_talk = _topics_by_talk(session, [talk.id for talk in talks])
    return TalkListResponse(
        items=[_talk_summary(talk, topics_by_talk.get(talk.id, [])) for talk in talks],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.get("/facets", response_model=CatalogFacetsResponse)
def catalog_facets(
    session: Session = Depends(get_database_session),
) -> CatalogFacetsResponse:
    topic_rows = session.execute(
        select(Topic.name_key, Topic.name)
        .join(TalkTopic, TalkTopic.topic_id == Topic.id)
        .distinct()
        .order_by(Topic.name_key, Topic.name)
    ).all()
    speaker_rows = session.execute(
        select(func.lower(Talk.speaker), Talk.speaker)
        .distinct()
        .order_by(func.lower(Talk.speaker), Talk.speaker)
    ).all()
    return CatalogFacetsResponse(
        topics=[name for _key, name in topic_rows],
        speakers=[name for _key, name in speaker_rows],
    )


@router.get("/{talk_id}", response_model=TalkSummary)
def get_talk(
    talk_id: Annotated[str, Path(min_length=1, max_length=250)],
    session: Session = Depends(get_database_session),
) -> TalkSummary:
    talk = session.scalar(select(Talk).where(Talk.id == talk_id))
    if talk is None:
        raise HTTPException(status_code=404, detail="Talk not found")
    topics = session.scalars(
        select(Topic.name)
        .join(TalkTopic, TalkTopic.topic_id == Topic.id)
        .where(TalkTopic.talk_id == talk.id)
        .order_by(Topic.name_key)
    ).all()
    return _talk_summary(talk, list(topics))
