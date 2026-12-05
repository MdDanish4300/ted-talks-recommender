"""Pydantic response schemas for the talk catalog API."""

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.recommendations import TalkSummary


class TalkListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[TalkSummary]
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=100)
    total_pages: int = Field(ge=0)


class CatalogFacetsResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    topics: list[str]
    speakers: list[str]
