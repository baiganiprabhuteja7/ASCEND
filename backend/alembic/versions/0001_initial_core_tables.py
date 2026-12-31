"""Initial core MVP tables for Ascend 2.0.

Revision ID: 0001_initial_core_tables
Revises:
Create Date: 2026-12-16
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_core_tables"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.set_updated_at()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        AS $$
        BEGIN
            NEW.updated_at = timezone('utc', now());
            RETURN NEW;
        END;
        $$;
        """
    )

    op.create_table(
        "profiles",
        sa.Column("id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("timezone", sa.String(length=64), server_default="UTC", nullable=False),
        sa.Column("theme", sa.String(length=10), server_default="dark", nullable=False),
        sa.Column("default_weekly_hours", sa.SmallInteger(), server_default="5", nullable=False),
        sa.Column(
            "default_skill_level", sa.String(length=40), server_default="beginner", nullable=False
        ),
        sa.Column(
            "preferred_learning_style",
            sa.String(length=60),
            server_default="mixed",
            nullable=False,
        ),
        sa.Column("default_constraints", sa.Text(), server_default="", nullable=False),
        sa.Column(
            "capacity_mode", sa.String(length=20), server_default="per_goal", nullable=False
        ),
        sa.Column(
            "onboarding_completed",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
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
        sa.CheckConstraint("char_length(btrim(full_name)) >= 2", name="ck_profiles_full_name_len"),
        sa.CheckConstraint("theme IN ('dark', 'light')", name="ck_profiles_theme"),
        sa.CheckConstraint("default_weekly_hours BETWEEN 1 AND 168", name="ck_profiles_weekly_hours"),
        sa.CheckConstraint(
            "capacity_mode IN ('per_goal', 'global')", name="ck_profiles_capacity_mode"
        ),
        sa.ForeignKeyConstraint(["id"], ["auth.users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "goals",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("category", sa.String(length=40), server_default="other", nullable=False),
        sa.Column("priority", sa.String(length=16), server_default="medium", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="not_started", nullable=False),
        sa.Column("skill_level", sa.String(length=40), nullable=False),
        sa.Column("target_date", sa.Date(), nullable=True),
        sa.Column("weekly_available_hours", sa.SmallInteger(), nullable=False),
        sa.Column(
            "learning_preferences", sa.String(length=120), server_default="mixed", nullable=False
        ),
        sa.Column("learning_constraints", sa.Text(), server_default="", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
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
        sa.CheckConstraint("char_length(btrim(title)) >= 3", name="ck_goals_title_len"),
        sa.CheckConstraint(
            "priority IN ('low', 'medium', 'high', 'critical')", name="ck_goals_priority"
        ),
        sa.CheckConstraint(
            "status IN ('not_started', 'in_progress', 'completed', 'archived')",
            name="ck_goals_status",
        ),
        sa.CheckConstraint("weekly_available_hours BETWEEN 1 AND 168", name="ck_goals_weekly_hours"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_goals_user_status_priority", "goals", ["user_id", "status", "priority"])
    op.create_index("ix_goals_user_target_date", "goals", ["user_id", "target_date"])
    op.execute(
        """
        CREATE UNIQUE INDEX uq_goals_user_active_title
        ON public.goals (user_id, lower(btrim(title)))
        WHERE status <> 'archived';
        """
    )

    op.create_table(
        "plan_revisions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("goal_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("mode", sa.String(length=20), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("weekly_hours_snapshot", sa.SmallInteger(), nullable=False),
        sa.Column("target_date_snapshot", sa.Date(), nullable=True),
        sa.Column("rule_pack_key", sa.String(length=60), nullable=True),
        sa.Column("summary", sa.Text(), server_default="", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.CheckConstraint("version >= 1", name="ck_plan_revisions_version"),
        sa.CheckConstraint("mode IN ('rule_engine', 'manual')", name="ck_plan_revisions_mode"),
        sa.ForeignKeyConstraint(["goal_id"], ["goals.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("goal_id", "version", name="uq_plan_revisions_goal_version"),
    )
    op.create_index("ix_plan_revisions_user_id", "plan_revisions", ["user_id"])
    op.execute(
        """
        CREATE UNIQUE INDEX uq_plan_revisions_one_active
        ON public.plan_revisions (goal_id)
        WHERE is_active = true;
        """
    )

    op.create_table(
        "milestones",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("goal_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("plan_revision_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("target_date", sa.Date(), nullable=True),
        sa.Column("origin", sa.String(length=20), server_default="manual", nullable=False),
        sa.Column("is_archived", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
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
        sa.CheckConstraint("char_length(btrim(title)) >= 2", name="ck_milestones_title_len"),
        sa.CheckConstraint("sequence >= 1", name="ck_milestones_sequence"),
        sa.CheckConstraint("origin IN ('manual', 'rule_engine')", name="ck_milestones_origin"),
        sa.ForeignKeyConstraint(["goal_id"], ["goals.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["plan_revision_id"], ["plan_revisions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_milestones_goal_archived_seq", "milestones", ["goal_id", "is_archived", "sequence"]
    )
    op.create_index("ix_milestones_user_archived", "milestones", ["user_id", "is_archived"])

    op.create_table(
        "tasks",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("goal_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("milestone_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("plan_revision_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("depends_on_task_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("priority", sa.String(length=16), server_default="medium", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="todo", nullable=False),
        sa.Column("origin", sa.String(length=20), server_default="manual", nullable=False),
        sa.Column("scheduled_date", sa.Date(), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("estimated_minutes", sa.Integer(), nullable=True),
        sa.Column("actual_minutes", sa.Integer(), nullable=True),
        sa.Column("completion_criteria", sa.Text(), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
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
        sa.CheckConstraint("char_length(btrim(title)) >= 3", name="ck_tasks_title_len"),
        sa.CheckConstraint("priority IN ('low', 'medium', 'high')", name="ck_tasks_priority"),
        sa.CheckConstraint(
            "status IN ('todo', 'in_progress', 'completed', 'archived')", name="ck_tasks_status"
        ),
        sa.CheckConstraint("origin IN ('manual', 'rule_engine')", name="ck_tasks_origin"),
        sa.CheckConstraint(
            "estimated_minutes IS NULL OR estimated_minutes BETWEEN 1 AND 1440",
            name="ck_tasks_estimated_minutes",
        ),
        sa.CheckConstraint(
            "actual_minutes IS NULL OR actual_minutes BETWEEN 1 AND 1440",
            name="ck_tasks_actual_minutes",
        ),
        sa.CheckConstraint(
            "depends_on_task_id IS NULL OR depends_on_task_id <> id",
            name="ck_tasks_no_self_dependency",
        ),
        sa.ForeignKeyConstraint(["depends_on_task_id"], ["tasks.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["goal_id"], ["goals.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["milestone_id"], ["milestones.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["plan_revision_id"], ["plan_revisions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_tasks_user_status_sched", "tasks", ["user_id", "status", "scheduled_date"])
    op.create_index("ix_tasks_goal_status", "tasks", ["goal_id", "status"])
    op.create_index("ix_tasks_milestone_id", "tasks", ["milestone_id"])

    op.create_table(
        "activity_records",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("entity_type", sa.String(length=30), nullable=False),
        sa.Column("entity_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("goal_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("summary", sa.String(length=240), nullable=False),
        sa.Column(
            "metadata",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "occurred_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["goal_id"], ["goals.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_activity_records_user_occurred", "activity_records", ["user_id", "occurred_at"]
    )

    for table_name in ("profiles", "goals", "milestones", "tasks"):
        op.execute(
            f"""
            CREATE TRIGGER trg_{table_name}_updated_at
            BEFORE UPDATE ON public.{table_name}
            FOR EACH ROW
            EXECUTE FUNCTION public.set_updated_at();
            """
        )


def downgrade() -> None:
    for table_name in ("tasks", "milestones", "goals", "profiles"):
        op.execute(f"DROP TRIGGER IF EXISTS trg_{table_name}_updated_at ON public.{table_name};")
    op.drop_table("activity_records")
    op.drop_table("tasks")
    op.drop_table("milestones")
    op.drop_table("plan_revisions")
    op.drop_table("goals")
    op.drop_table("profiles")
    op.execute("DROP FUNCTION IF EXISTS public.set_updated_at();")
