"""Phase 9 engagement tables: challenges, skills, contributions, journal + RLS.

Revision ID: 0003_engagement_modules
Revises: 0002_rls_policies
Create Date: 2026-12-16
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003_engagement_modules"
down_revision: str | Sequence[str] | None = "0002_rls_policies"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

USER_OWNED_ENGAGEMENT_TABLES = (
    "challenge_participants",
    "skills",
    "goal_skills",
    "contributions",
    "journal_entries",
)


def upgrade() -> None:
    op.create_table(
        "challenges",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("slug", sa.String(length=80), nullable=False),
        sa.Column("category", sa.String(length=20), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("difficulty", sa.String(length=30), nullable=False),
        sa.Column("duration_days", sa.SmallInteger(), nullable=False),
        sa.Column(
            "steps",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.CheckConstraint("category IN ('learn', 'make', 'connect')", name="ck_challenges_category"),
        sa.CheckConstraint("duration_days >= 1", name="ck_challenges_duration"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug"),
    )

    op.create_table(
        "challenge_participants",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("challenge_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("linked_goal_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="active", nullable=False),
        sa.Column(
            "completed_step_ids",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("reflection_notes", sa.Text(), server_default="", nullable=False),
        sa.Column(
            "joined_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('active', 'completed', 'abandoned')",
            name="ck_challenge_participants_status",
        ),
        sa.ForeignKeyConstraint(["challenge_id"], ["challenges.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["linked_goal_id"], ["goals.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.execute(
        """
        CREATE UNIQUE INDEX uq_challenge_participants_active
        ON public.challenge_participants (user_id, challenge_id)
        WHERE status = 'active';
        """
    )

    op.create_table(
        "skills",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("category", sa.String(length=40), server_default="general", nullable=False),
        sa.Column(
            "proficiency", sa.String(length=24), server_default="exploring", nullable=False
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.CheckConstraint("char_length(btrim(name)) >= 2", name="ck_skills_name_len"),
        sa.CheckConstraint(
            "proficiency IN ('exploring', 'practicing', 'proficient', 'advanced')",
            name="ck_skills_proficiency",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.execute(
        """
        CREATE UNIQUE INDEX uq_skills_user_name
        ON public.skills (user_id, lower(btrim(name)));
        """
    )

    op.create_table(
        "goal_skills",
        sa.Column("goal_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("skill_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["goal_id"], ["goals.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["skill_id"], ["skills.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("goal_id", "skill_id"),
    )

    op.create_table(
        "contributions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("goal_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("skill_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("category", sa.String(length=40), server_default="other", nullable=False),
        sa.Column("impact_summary", sa.Text(), server_default="", nullable=False),
        sa.Column("evidence_url", sa.String(length=2048), nullable=True),
        sa.Column(
            "occurred_on", sa.Date(), server_default=sa.text("CURRENT_DATE"), nullable=False
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.CheckConstraint("char_length(btrim(title)) >= 3", name="ck_contributions_title_len"),
        sa.ForeignKeyConstraint(["goal_id"], ["goals.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["skill_id"], ["skills.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_contributions_user_occurred", "contributions", ["user_id", "occurred_on"]
    )

    op.create_table(
        "journal_entries",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("goal_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("entry_type", sa.String(length=20), server_default="daily", nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("challenges_faced", sa.Text(), server_default="", nullable=False),
        sa.Column("lessons_learned", sa.Text(), server_default="", nullable=False),
        sa.Column("wins", sa.Text(), server_default="", nullable=False),
        sa.Column(
            "entry_date", sa.Date(), server_default=sa.text("CURRENT_DATE"), nullable=False
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "entry_type IN ('daily', 'weekly', 'milestone', 'lesson')",
            name="ck_journal_entry_type",
        ),
        sa.CheckConstraint("char_length(btrim(title)) >= 2", name="ck_journal_title_len"),
        sa.ForeignKeyConstraint(["goal_id"], ["goals.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_journal_entries_user_date", "journal_entries", ["user_id", "entry_date"])

    for table_name in (
        "challenge_participants",
        "skills",
        "contributions",
        "journal_entries",
    ):
        op.execute(
            f"""
            CREATE TRIGGER trg_{table_name}_updated_at
            BEFORE UPDATE ON public.{table_name}
            FOR EACH ROW
            EXECUTE FUNCTION public.set_updated_at();
            """
        )

    # Curated challenges catalog: read-only for authenticated users.
    op.execute("GRANT SELECT ON TABLE public.challenges TO authenticated;")
    op.execute("ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE public.challenges FORCE ROW LEVEL SECURITY;")
    op.execute(
        """
        CREATE POLICY challenges_read_active ON public.challenges
        AS PERMISSIVE
        FOR SELECT
        TO authenticated
        USING (is_active = true);
        """
    )

    for table_name in USER_OWNED_ENGAGEMENT_TABLES:
        op.execute(
            f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.{table_name} TO authenticated;"
        )
        op.execute(f"ALTER TABLE public.{table_name} ENABLE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE public.{table_name} FORCE ROW LEVEL SECURITY;")
        op.execute(
            f"""
            CREATE POLICY {table_name}_owner_isolation ON public.{table_name}
            AS PERMISSIVE
            FOR ALL
            TO authenticated
            USING (user_id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid)
            WITH CHECK (user_id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid);
            """
        )


def downgrade() -> None:
    for table_name in USER_OWNED_ENGAGEMENT_TABLES:
        op.execute(f"DROP POLICY IF EXISTS {table_name}_owner_isolation ON public.{table_name};")
        op.execute(f"ALTER TABLE public.{table_name} NO FORCE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE public.{table_name} DISABLE ROW LEVEL SECURITY;")

    op.execute("DROP POLICY IF EXISTS challenges_read_active ON public.challenges;")
    op.execute("ALTER TABLE public.challenges NO FORCE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE public.challenges DISABLE ROW LEVEL SECURITY;")

    for table_name in ("journal_entries", "contributions", "skills", "challenge_participants"):
        op.execute(f"DROP TRIGGER IF EXISTS trg_{table_name}_updated_at ON public.{table_name};")

    op.drop_table("journal_entries")
    op.drop_table("contributions")
    op.drop_table("goal_skills")
    op.drop_table("skills")
    op.drop_table("challenge_participants")
    op.drop_table("challenges")
