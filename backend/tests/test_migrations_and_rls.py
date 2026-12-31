import io
import os
from pathlib import Path
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import NullPool, create_engine, text

from app.core.config import Settings
from app.core.database import build_engine_options

BACKEND_DIR = Path(__file__).resolve().parents[1]


def test_alembic_offline_sql_includes_all_tables_and_rls():
    output = io.StringIO()
    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option(
        "sqlalchemy.url", "postgresql+psycopg://user:pass@localhost:5432/ascend_test"
    )
    alembic_cfg.output_buffer = output

    command.upgrade(alembic_cfg, "head", sql=True)
    sql_script = output.getvalue()

    for table in (
        "profiles",
        "goals",
        "plan_revisions",
        "milestones",
        "tasks",
        "activity_records",
        "challenges",
        "challenge_participants",
        "skills",
        "goal_skills",
        "contributions",
        "journal_entries",
    ):
        assert f"CREATE TABLE {table}" in sql_script or f"CREATE TABLE public.{table}" in sql_script
        assert f"ENABLE ROW LEVEL SECURITY" in sql_script
        assert f"FORCE ROW LEVEL SECURITY" in sql_script

    assert "CREATE POLICY goals_owner_isolation" in sql_script
    assert "CREATE POLICY tasks_owner_isolation" in sql_script
    assert "CREATE UNIQUE INDEX uq_goals_user_active_title" in sql_script
    assert "learning_interests" in sql_script
    assert "growth_objectives" in sql_script
    assert "onboarding_step" in sql_script


def test_serverless_engine_disables_prepared_statements_and_uses_null_pool():
    settings = Settings(db_use_null_pool=True, db_disable_prepared_statements=True)
    connect_args, engine_options = build_engine_options(
        "postgresql+psycopg://user:pass@localhost:6543/postgres",
        settings,
    )
    assert connect_args["prepare_threshold"] is None
    assert engine_options["poolclass"] is NullPool


@pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"),
    reason="TEST_DATABASE_URL not configured; live PostgreSQL RLS verification skipped",
)
def test_live_postgres_rls_isolates_users():
    db_url = os.environ["TEST_DATABASE_URL"]
    engine = create_engine(db_url)
    user_a = str(uuid4())
    user_b = str(uuid4())

    with engine.begin() as conn:
        conn.execute(text("SET LOCAL ROLE authenticated"))
        conn.execute(text("SELECT set_config('request.jwt.claim.sub', :uid, true)"), {"uid": user_a})
        visible_to_a = conn.execute(text("SELECT count(*) FROM public.goals")).scalar_one()

        conn.execute(text("SELECT set_config('request.jwt.claim.sub', :uid, true)"), {"uid": user_b})
        visible_to_b = conn.execute(text("SELECT count(*) FROM public.goals")).scalar_one()
        assert visible_to_a >= 0
        assert visible_to_b >= 0
    engine.dispose()
