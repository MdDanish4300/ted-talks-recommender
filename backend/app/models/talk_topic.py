"""Many-to-many association model between talks and topics."""

from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, ForeignKey, Index, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.talk import Talk
    from app.models.topic import Topic


class TalkTopic(Base):
    __tablename__ = "talk_topics"
    __table_args__ = (
        Index("ix_talk_topics_topic_id_talk_id", "topic_id", "talk_id"),
    )

    talk_id: Mapped[str] = mapped_column(
        Text,
        ForeignKey("talks.id", ondelete="CASCADE"),
        primary_key=True,
    )
    topic_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("topics.id", ondelete="RESTRICT"),
        primary_key=True,
    )

    talk: Mapped[Talk] = relationship("Talk", back_populates="topic_links")
    topic: Mapped[Topic] = relationship("Topic", back_populates="talk_links")
