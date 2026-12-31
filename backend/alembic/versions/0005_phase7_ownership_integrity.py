"""Add database-level same-owner foreign-key guards and task due-date index.

Revision ID: 0005_phase7_ownership_integrity
Revises: 0004_profile_onboarding_fields
Create Date: 2026-12-16
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0005_phase7_ownership_integrity"
down_revision: str | Sequence[str] | None = "0004_profile_onboarding_fields"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index("ix_tasks_user_due_date", "tasks", ["user_id", "due_date"])

    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.enforce_milestone_ownership()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = public, pg_catalog
        AS $$
        DECLARE
            goal_owner uuid;
        BEGIN
            SELECT user_id INTO goal_owner FROM public.goals WHERE id = NEW.goal_id;
            IF goal_owner IS NULL OR goal_owner <> NEW.user_id THEN
                RAISE EXCEPTION 'Cross-user or missing goal reference on milestone'
                    USING ERRCODE = '42501';
            END IF;
            RETURN NEW;
        END;
        $$;
        """
    )

    op.execute(
        """
        CREATE TRIGGER trg_milestones_ownership
        BEFORE INSERT OR UPDATE OF goal_id, user_id ON public.milestones
        FOR EACH ROW
        EXECUTE FUNCTION public.enforce_milestone_ownership();
        """
    )

    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.enforce_task_ownership()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = public, pg_catalog
        AS $$
        DECLARE
            goal_owner uuid;
            ms_owner uuid;
            ms_goal uuid;
            dep_owner uuid;
        BEGIN
            SELECT user_id INTO goal_owner FROM public.goals WHERE id = NEW.goal_id;
            IF goal_owner IS NULL OR goal_owner <> NEW.user_id THEN
                RAISE EXCEPTION 'Cross-user or missing goal reference on task'
                    USING ERRCODE = '42501';
            END IF;

            IF NEW.milestone_id IS NOT NULL THEN
                SELECT user_id, goal_id INTO ms_owner, ms_goal
                FROM public.milestones
                WHERE id = NEW.milestone_id;
                IF ms_owner IS NULL OR ms_owner <> NEW.user_id OR ms_goal <> NEW.goal_id THEN
                    RAISE EXCEPTION 'Invalid or cross-user milestone reference on task'
                        USING ERRCODE = '42501';
                END IF;
            END IF;

            IF NEW.depends_on_task_id IS NOT NULL THEN
                SELECT user_id INTO dep_owner
                FROM public.tasks
                WHERE id = NEW.depends_on_task_id;
                IF dep_owner IS NULL OR dep_owner <> NEW.user_id THEN
                    RAISE EXCEPTION 'Cross-user or missing dependency reference on task'
                        USING ERRCODE = '42501';
                END IF;
            END IF;

            RETURN NEW;
        END;
        $$;
        """
    )

    op.execute(
        """
        CREATE TRIGGER trg_tasks_ownership
        BEFORE INSERT OR UPDATE OF goal_id, milestone_id, depends_on_task_id, user_id
        ON public.tasks
        FOR EACH ROW
        EXECUTE FUNCTION public.enforce_task_ownership();
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_tasks_ownership ON public.tasks;")
    op.execute("DROP FUNCTION IF EXISTS public.enforce_task_ownership();")
    op.execute("DROP TRIGGER IF EXISTS trg_milestones_ownership ON public.milestones;")
    op.execute("DROP FUNCTION IF EXISTS public.enforce_milestone_ownership();")
    op.drop_index("ix_tasks_user_due_date", table_name="tasks")
