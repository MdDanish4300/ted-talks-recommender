"""initial catalog schema

Revision ID: cb54d1f6f374
Revises: 
Create Date: 2026-11-19 13:46:54.534221
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'cb54d1f6f374'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "talks",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("source_order", sa.Integer(), nullable=False),
        sa.Column("ted_url", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("speaker", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), server_default=sa.text("''"), nullable=False),
        sa.Column("duration_minutes", postgresql.DOUBLE_PRECISION(), nullable=False),
        sa.Column("film_date", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("duration_minutes > 0", name="ck_talks_duration_minutes_positive"),
        sa.CheckConstraint("source_order >= 0", name="ck_talks_source_order_nonnegative"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("source_order"),
        sa.UniqueConstraint("ted_url"),
    )
    op.create_table(
        "topics",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("name_key", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name_key"),
    )
    op.create_table(
        "talk_topics",
        sa.Column("talk_id", sa.Text(), nullable=False),
        sa.Column("topic_id", sa.BigInteger(), nullable=False),
        sa.ForeignKeyConstraint(["talk_id"], ["talks.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("talk_id", "topic_id"),
    )
    op.create_index("ix_talks_speaker", "talks", ["speaker"], unique=False)
    op.create_index("ix_talks_title", "talks", ["title"], unique=False)
    op.create_index("ix_talks_duration_minutes", "talks", ["duration_minutes"], unique=False)
    op.create_index("ix_talks_film_date", "talks", ["film_date"], unique=False)
    op.create_index("ix_talk_topics_topic_id_talk_id", "talk_topics", ["topic_id", "talk_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_talk_topics_topic_id_talk_id", table_name="talk_topics")
    op.drop_index("ix_talks_film_date", table_name="talks")
    op.drop_index("ix_talks_duration_minutes", table_name="talks")
    op.drop_index("ix_talks_title", table_name="talks")
    op.drop_index("ix_talks_speaker", table_name="talks")
    op.drop_table("talk_topics")
    op.drop_table("topics")
    op.drop_table("talks")
