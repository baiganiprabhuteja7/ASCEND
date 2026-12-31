from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import JSON, Boolean, CheckConstraint, DateTime, SmallInteger, String, Text, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid4())


class Profile(Base):
    """User profile and consolidated personal preferences (1:1 with auth.users)."""

    __tablename__ = "profiles"
    __table_args__ = (
        CheckConstraint("char_length(btrim(full_name)) >= 2", name="ck_profiles_full_name_len"),
        CheckConstraint("theme IN ('dark', 'light')", name="ck_profiles_theme"),
        CheckConstraint(
            "default_weekly_hours BETWEEN 1 AND 168",
            name="ck_profiles_weekly_hours",
        ),
        CheckConstraint(
            "capacity_mode IN ('per_goal', 'global')",
            name="ck_profiles_capacity_mode",
        ),
        CheckConstraint(
            "onboarding_step BETWEEN 1 AND 4",
            name="ck_profiles_onboarding_step",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC")
    theme: Mapped[str] = mapped_column(String(10), nullable=False, default="dark")
    default_weekly_hours: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=5)
    default_skill_level: Mapped[str] = mapped_column(
        String(40), nullable=False, default="beginner"
    )
    preferred_learning_style: Mapped[str] = mapped_column(
        String(60), nullable=False, default="mixed"
    )
    learning_interests: Mapped[list[str]] = mapped_column(
        JSONB().with_variant(JSON(), "sqlite"), nullable=False, default=list
    )
    growth_objectives: Mapped[str] = mapped_column(Text, nullable=False, default="")
    default_constraints: Mapped[str] = mapped_column(Text, nullable=False, default="")
    capacity_mode: Mapped[str] = mapped_column(String(20), nullable=False, default="per_goal")
    onboarding_step: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
