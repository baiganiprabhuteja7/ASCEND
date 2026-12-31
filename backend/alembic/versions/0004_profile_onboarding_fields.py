"""Add onboarding interests, growth objectives, and step progress to profiles.

Revision ID: 0004_profile_onboarding_fields
Revises: 0003_engagement_modules
Create Date: 2026-12-16
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004_profile_onboarding_fields"
down_revision: str | Sequence[str] | None = "0003_engagement_modules"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "profiles",
        sa.Column(
            "learning_interests",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
    )
    op.add_column(
        "profiles",
        sa.Column("growth_objectives", sa.Text(), server_default="", nullable=False),
    )
    op.add_column(
        "profiles",
        sa.Column("onboarding_step", sa.SmallInteger(), server_default="1", nullable=False),
    )
    op.create_check_constraint(
        "ck_profiles_onboarding_step",
        "profiles",
        "onboarding_step BETWEEN 1 AND 4",
    )


def downgrade() -> None:
    op.drop_constraint("ck_profiles_onboarding_step", "profiles", type_="check")
    op.drop_column("profiles", "onboarding_step")
    op.drop_column("profiles", "growth_objectives")
    op.drop_column("profiles", "learning_interests")
