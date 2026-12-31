import os
from collections.abc import Generator
from pathlib import Path
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import Settings, get_settings


def _configure_windows_libpq() -> None:
    """Allow psycopg pure-python ctypes mode to locate signed system libpq.dll on Windows."""
    if os.name != "nt":
        return
    if os.environ.get("PSYCOPG_IMPL", "").lower() != "python":
        return
    candidates = [
        Path(r"C:\Program Files\PostgreSQL\18\bin"),
        Path(r"C:\Program Files\PostgreSQL\17\bin"),
        Path(r"C:\Program Files\PostgreSQL\16\bin"),
    ]
    custom_dir = os.environ.get("PG_LIBPQ_DIR", "").strip()
    if custom_dir:
        candidates.insert(0, Path(custom_dir))
    for candidate in candidates:
        if (candidate / "libpq.dll").is_file():
            os.add_dll_directory(str(candidate))
            return


_configure_windows_libpq()


class Base(DeclarativeBase):
    """Declarative base for all Ascend 2.0 ORM models."""


def build_engine_options(
    database_url: str,
    settings: Settings | None = None,
) -> tuple[dict[str, object], dict[str, object]]:
    """Compute SQLAlchemy connect_args and engine_options for Supabase/PgBouncer pooling."""
    active_settings = settings or get_settings()
    connect_args: dict[str, object] = {}
    engine_options: dict[str, object] = {"pool_pre_ping": True}

    if database_url.startswith("postgresql") and active_settings.db_disable_prepared_statements:
        # PgBouncer transaction-mode pooler requires disabling automatic psycopg prepared statements.
        connect_args["prepare_threshold"] = None

    if active_settings.db_use_null_pool and not database_url.endswith(":memory:"):
        engine_options["poolclass"] = NullPool

    return connect_args, engine_options


def build_engine(database_url: str, settings: Settings | None = None) -> Engine:
    """Create a SQLAlchemy engine tuned for Supabase/PgBouncer serverless pooling."""
    connect_args, engine_options = build_engine_options(database_url, settings)
    return create_engine(database_url, connect_args=connect_args, **engine_options)


def build_session_factory(settings: Settings | None = None) -> sessionmaker[Session] | None:
    active_settings = settings or get_settings()
    if not active_settings.database_url.strip():
        return None
    engine = build_engine(active_settings.database_url.strip(), active_settings)
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


_session_factory = build_session_factory()


def get_db() -> Generator[Session, None, None]:
    """Yield a database session if DATABASE_URL is configured."""
    if _session_factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection is not configured",
        )
    with _session_factory() as session:
        yield session


def set_rls_context(db: Session, user_id: str, rls_role: str | None = None) -> None:
    """Bind least-privilege PostgreSQL role and JWT subject claim to the current transaction."""
    validated_uid = str(UUID(user_id))
    dialect_name = db.bind.dialect.name if db.bind is not None else ""
    if dialect_name != "postgresql":
        return

    role = (rls_role or get_settings().db_rls_role).strip()
    if not role.replace("_", "").isalnum():
        raise ValueError("Invalid RLS role identifier")

    db.execute(text(f"SET LOCAL ROLE {role}"))
    db.execute(
        text("SELECT set_config('request.jwt.claim.sub', :uid, true)"),
        {"uid": validated_uid},
    )


def check_database_health(settings: Settings | None = None) -> str:
    """Verify live database connectivity without exposing connection details."""
    active_settings = settings or get_settings()
    if not active_settings.database_url.strip():
        return "unconfigured"
    if _session_factory is None:
        return "unconfigured"
    try:
        with _session_factory() as session:
            session.execute(text("SELECT 1"))
        return "connected"
    except Exception:
        return "error"
