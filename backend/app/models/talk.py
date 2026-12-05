"""TED Talk catalog model."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, Index, Integer, Text, text
from sqlalchemy.dialects.postgresql import DOUBLE_PRECISION
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.talk_topic import TalkTopic


class Talk(Base):
    __tablename__ = "talks"
    __table_args__ = (
        CheckConstraint("source_order >= 0", name="ck_talks_source_order_nonnegative"),
        CheckConstraint("duration_minutes > 0", name="ck_talks_duration_minutes_positive"),
        Index("ix_talks_speaker", "speaker"),
        Index("ix_talks_title", "title"),
        Index("ix_talks_duration_minutes", "duration_minutes"),
        Index("ix_talks_film_date", "film_date"),
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    # Internal CSV/matrix alignment metadata; this is not the public talk ID.
    source_order: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    ted_url: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    speaker: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default="",
        server_default=text("''"),
    )
    duration_minutes: Mapped[float] = mapped_column(DOUBLE_PRECISION, nullable=False)
    film_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    topic_links: Mapped[list[TalkTopic]] = relationship(
        "TalkTopic",
        back_populates="talk",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
