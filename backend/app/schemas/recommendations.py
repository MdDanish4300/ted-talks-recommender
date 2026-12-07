from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class TalkSummary(BaseModel):
    """Display fields compatible with the existing frontend Talk contract."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    id: str
    title: str
    speaker: str
    description: str
    topics: list[str]
    duration: float
    year: int | None
    image: str | None = None
    ted_url: str = Field(serialization_alias="tedUrl")


class RecommendationItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    talk: TalkSummary
    score: float = Field(description="TF-IDF cosine ranking score; not a probability or confidence")
    reason: str
    matched_topics: list[str] = Field(default_factory=list, serialization_alias="matchedTopics")


class RecommendationResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    strategy: Literal["tfidf", "hybrid_experimental"]
    items: list[RecommendationItem]
    total: int = Field(ge=0)


class InterestRecommendationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    interests: list[Annotated[str, Field(min_length=1, max_length=100)]] = Field(max_length=20)
    limit: int = Field(default=5, ge=1, le=50)
