"""Enforce PostgreSQL Row-Level Security and least-privilege role policies.

Revision ID: 0002_rls_policies
Revises: 0001_initial_core_tables
Create Date: 2026-12-16
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002_rls_policies"
down_revision: str | Sequence[str] | None = "0001_initial_core_tables"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CORE_USER_TABLES = (
    ("profiles", "id"),
    ("goals", "user_id"),
    ("plan_revisions", "user_id"),
    ("milestones", "user_id"),
    ("tasks", "user_id"),
    ("activity_records", "user_id"),
)


def upgrade() -> None:
    # Ensure a non-bypassrls 'authenticated' role exists on vanilla PostgreSQL as well as Supabase.
    op.execute(
        """
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                CREATE ROLE authenticated NOLOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
            END IF;
        END
        $$;
        """
    )
    op.execute("GRANT USAGE ON SCHEMA public TO authenticated;")

    for table_name, owner_col in CORE_USER_TABLES:
        op.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.{table_name} TO authenticated;")
        op.execute(f"ALTER TABLE public.{table_name} ENABLE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE public.{table_name} FORCE ROW LEVEL SECURITY;")
        op.execute(
            f"""
            CREATE POLICY {table_name}_owner_isolation ON public.{table_name}
            AS PERMISSIVE
            FOR ALL
            TO authenticated
            USING ({owner_col} = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid)
            WITH CHECK ({owner_col} = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid);
            """
        )


def downgrade() -> None:
    for table_name, _owner_col in CORE_USER_TABLES:
        op.execute(f"DROP POLICY IF EXISTS {table_name}_owner_isolation ON public.{table_name};")
        op.execute(f"ALTER TABLE public.{table_name} NO FORCE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE public.{table_name} DISABLE ROW LEVEL SECURITY;")
