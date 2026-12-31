"""Phase 9 curated challenges seed + engagement FK ownership triggers.

Revision ID: 0006_phase9_engagement_integrity
Revises: 0005_phase7_ownership_integrity
Create Date: 2026-12-26
"""

from collections.abc import Sequence
import json

from alembic import op

revision: str = "0006_phase9_engagement_integrity"
down_revision: str | Sequence[str] | None = "0005_phase7_ownership_integrity"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CHALLENGES_SEED = [
    {
        "slug": "learn-system-design-7d",
        "category": "learn",
        "title": "7-Day System Design Foundations",
        "description": "Study core scalability building blocks—caching, indexing, queues, and consistency—with concise written takeaways.",
        "difficulty": "intermediate",
        "duration_days": 7,
        "steps": [
            {"id": "s1", "title": "Map latency, throughput, and SLA fundamentals"},
            {"id": "s2", "title": "Design read/write paths and database indexing strategy"},
            {"id": "s3", "title": "Compare caching invalidation patterns"},
            {"id": "s4", "title": "Draft an end-to-end architecture note for one real service"},
        ],
    },
    {
        "slug": "learn-sql-query-tuning-5d",
        "category": "learn",
        "title": "5-Day SQL Query Tuning Sprint",
        "description": "Practice reading query plans, eliminating N+1 patterns, and indexing composite filters cleanly.",
        "difficulty": "beginner",
        "duration_days": 5,
        "steps": [
            {"id": "s1", "title": "Inspect EXPLAIN ANALYZE output on 3 slow queries"},
            {"id": "s2", "title": "Design selective composite B-tree indexes"},
            {"id": "s3", "title": "Refactor one N+1 loop into a consolidated query"},
        ],
    },
    {
        "slug": "make-ship-cli-utility-7d",
        "category": "make",
        "title": "Build & Document a Focused CLI Tool",
        "description": "Scope, build, test, and document a small deterministic command-line utility solving a real workflow bottleneck.",
        "difficulty": "intermediate",
        "duration_days": 7,
        "steps": [
            {"id": "s1", "title": "Define CLI inputs, outputs, and edge-case behavior"},
            {"id": "s2", "title": "Implement core command logic with clean error handling"},
            {"id": "s3", "title": "Add automated unit tests for valid and invalid inputs"},
            {"id": "s4", "title": "Publish usage examples and verification notes"},
        ],
    },
    {
        "slug": "make-portfolio-case-study-10d",
        "category": "make",
        "title": "Publish a Technical Case Study",
        "description": "Turn a completed project into a structured portfolio write-up with measurable before/after metrics.",
        "difficulty": "beginner",
        "duration_days": 10,
        "steps": [
            {"id": "s1", "title": "Summarize problem context and architectural constraints"},
            {"id": "s2", "title": "Document key trade-offs and deterministic design choices"},
            {"id": "s3", "title": "Record verified metrics and attach evidence link"},
        ],
    },
    {
        "slug": "connect-peer-code-review-5d",
        "category": "connect",
        "title": "Conduct 3 Constructive Peer Reviews",
        "description": "Practice actionable, respectful technical feedback focused on correctness, clarity, and edge cases.",
        "difficulty": "beginner",
        "duration_days": 5,
        "steps": [
            {"id": "s1", "title": "Review first PR/artifact with concrete edge-case notes"},
            {"id": "s2", "title": "Review second PR/artifact focusing on readability"},
            {"id": "s3", "title": "Summarize 2 communication lessons in your Growth Journal"},
        ],
    },
    {
        "slug": "connect-mentor-feedback-loop-14d",
        "category": "connect",
        "title": "Two-Week Mentor & Peer Feedback Loop",
        "description": "Share a milestone deliverable with a peer or mentor, gather critique, and ship one targeted iteration.",
        "difficulty": "intermediate",
        "duration_days": 14,
        "steps": [
            {"id": "s1", "title": "Prepare a 1-page brief and specific feedback questions"},
            {"id": "s2", "title": "Run feedback conversation and log key critiques"},
            {"id": "s3", "title": "Apply top improvement and share follow-up update"},
        ],
    },
]


def upgrade() -> None:
    for item in CHALLENGES_SEED:
        steps_json = json.dumps(item["steps"]).replace("'", "''")
        title_esc = item["title"].replace("'", "''")
        desc_esc = item["description"].replace("'", "''")
        op.execute(
            f"""
            INSERT INTO public.challenges (slug, category, title, description, difficulty, duration_days, steps, is_active)
            VALUES (
                '{item["slug"]}',
                '{item["category"]}',
                '{title_esc}',
                '{desc_esc}',
                '{item["difficulty"]}',
                {item["duration_days"]},
                '{steps_json}'::jsonb,
                true
            )
            ON CONFLICT (slug) DO NOTHING;
            """
        )

    # Same-user foreign-key triggers for Phase 9 engagement tables
    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.enforce_challenge_participant_ownership()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = public, pg_catalog
        AS $$
        BEGIN
            IF NEW.linked_goal_id IS NOT NULL THEN
                IF NOT EXISTS (
                    SELECT 1 FROM public.goals g
                    WHERE g.id = NEW.linked_goal_id AND g.user_id = NEW.user_id
                ) THEN
                    RAISE EXCEPTION 'linked_goal_id must belong to the same user';
                END IF;
            END IF;
            RETURN NEW;
        END;
        $$;

        DROP TRIGGER IF EXISTS trg_challenge_participants_ownership ON public.challenge_participants;
        CREATE TRIGGER trg_challenge_participants_ownership
        BEFORE INSERT OR UPDATE ON public.challenge_participants
        FOR EACH ROW EXECUTE FUNCTION public.enforce_challenge_participant_ownership();
        """
    )

    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.enforce_goal_skill_ownership()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = public, pg_catalog
        AS $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM public.goals g
                WHERE g.id = NEW.goal_id AND g.user_id = NEW.user_id
            ) THEN
                RAISE EXCEPTION 'goal_id must belong to the same user';
            END IF;
            IF NOT EXISTS (
                SELECT 1 FROM public.skills s
                WHERE s.id = NEW.skill_id AND s.user_id = NEW.user_id
            ) THEN
                RAISE EXCEPTION 'skill_id must belong to the same user';
            END IF;
            RETURN NEW;
        END;
        $$;

        DROP TRIGGER IF EXISTS trg_goal_skills_ownership ON public.goal_skills;
        CREATE TRIGGER trg_goal_skills_ownership
        BEFORE INSERT OR UPDATE ON public.goal_skills
        FOR EACH ROW EXECUTE FUNCTION public.enforce_goal_skill_ownership();
        """
    )

    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.enforce_contribution_ownership()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = public, pg_catalog
        AS $$
        BEGIN
            IF NEW.goal_id IS NOT NULL THEN
                IF NOT EXISTS (
                    SELECT 1 FROM public.goals g
                    WHERE g.id = NEW.goal_id AND g.user_id = NEW.user_id
                ) THEN
                    RAISE EXCEPTION 'goal_id must belong to the same user';
                END IF;
            END IF;
            IF NEW.skill_id IS NOT NULL THEN
                IF NOT EXISTS (
                    SELECT 1 FROM public.skills s
                    WHERE s.id = NEW.skill_id AND s.user_id = NEW.user_id
                ) THEN
                    RAISE EXCEPTION 'skill_id must belong to the same user';
                END IF;
            END IF;
            RETURN NEW;
        END;
        $$;

        DROP TRIGGER IF EXISTS trg_contributions_ownership ON public.contributions;
        CREATE TRIGGER trg_contributions_ownership
        BEFORE INSERT OR UPDATE ON public.contributions
        FOR EACH ROW EXECUTE FUNCTION public.enforce_contribution_ownership();
        """
    )

    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.enforce_journal_entry_ownership()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = public, pg_catalog
        AS $$
        BEGIN
            IF NEW.goal_id IS NOT NULL THEN
                IF NOT EXISTS (
                    SELECT 1 FROM public.goals g
                    WHERE g.id = NEW.goal_id AND g.user_id = NEW.user_id
                ) THEN
                    RAISE EXCEPTION 'goal_id must belong to the same user';
                END IF;
            END IF;
            RETURN NEW;
        END;
        $$;

        DROP TRIGGER IF EXISTS trg_journal_entries_ownership ON public.journal_entries;
        CREATE TRIGGER trg_journal_entries_ownership
        BEFORE INSERT OR UPDATE ON public.journal_entries
        FOR EACH ROW EXECUTE FUNCTION public.enforce_journal_entry_ownership();
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_journal_entries_ownership ON public.journal_entries;")
    op.execute("DROP FUNCTION IF EXISTS public.enforce_journal_entry_ownership();")
    op.execute("DROP TRIGGER IF EXISTS trg_contributions_ownership ON public.contributions;")
    op.execute("DROP FUNCTION IF EXISTS public.enforce_contribution_ownership();")
    op.execute("DROP TRIGGER IF EXISTS trg_goal_skills_ownership ON public.goal_skills;")
    op.execute("DROP FUNCTION IF EXISTS public.enforce_goal_skill_ownership();")
    op.execute("DROP TRIGGER IF EXISTS trg_challenge_participants_ownership ON public.challenge_participants;")
    op.execute("DROP FUNCTION IF EXISTS public.enforce_challenge_participant_ownership();")
    slugs = ", ".join(f"'{item['slug']}'" for item in CHALLENGES_SEED)
    op.execute(f"DELETE FROM public.challenges WHERE slug IN ({slugs});")
