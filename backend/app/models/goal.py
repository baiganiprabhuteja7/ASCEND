from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.profile import new_uuid, utc_now


class Goal(Base):
    __tablename__ = "goals"
    __table_args__ = (
        CheckConstraint("char_length(btrim(title)) >= 3", name="ck_goals_title_len"),
        CheckConstraint(
            "priority IN ('low', 'medium', 'high', 'critical')",
            name="ck_goals_priority",
        ),
        CheckConstraint(
            "status IN ('not_started', 'in_progress', 'completed', 'archived')",
            name="ck_goals_status",
        ),
        CheckConstraint(
            "weekly_available_hours BETWEEN 1 AND 168",
            name="ck_goals_weekly_hours",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="other")
    priority: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="not_started")
    skill_level: Mapped[str] = mapped_column(String(40), nullable=False)
    target_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    weekly_available_hours: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    learning_preferences: Mapped[str] = mapped_column(String(120), nullable=False, default="mixed")
    learning_constraints: Mapped[str] = mapped_column(Text, nullable=False, default="")
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    revisions: Mapped[list["PlanRevision"]] = relationship(
        back_populates="goal", cascade="all, delete-orphan", passive_deletes=True
    )
    milestones: Mapped[list["Milestone"]] = relationship(
        back_populates="goal", cascade="all, delete-orphan", passive_deletes=True
    )


class PlanRevision(Base):
    __tablename__ = "plan_revisions"
    __table_args__ = (
        CheckConstraint("version >= 1", name="ck_plan_revisions_version"),
        CheckConstraint("mode IN ('rule_engine', 'manual')", name="ck_plan_revisions_mode"),
        UniqueConstraint("goal_id", "version", name="uq_plan_revisions_goal_version"),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    goal_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("goals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    mode: Mapped[str] = mapped_column(String(20), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    weekly_hours_snapshot: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    target_date_snapshot: Mapped[date | None] = mapped_column(Date, nullable=True)
    rule_pack_key: Mapped[str | None] = mapped_column(String(60), nullable=True)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

    goal: Mapped[Goal] = relationship(back_populates="revisions")


class Milestone(Base):
    __tablename__ = "milestones"
    __table_args__ = (
        CheckConstraint("char_length(btrim(title)) >= 2", name="ck_milestones_title_len"),
        CheckConstraint("sequence >= 1", name="ck_milestones_sequence"),
        CheckConstraint("origin IN ('manual', 'rule_engine')", name="ck_milestones_origin"),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    goal_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("goals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    plan_revision_id: Mapped[str | None] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("plan_revisions.id", ondelete="SET NULL"),
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    target_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    origin: Mapped[str] = mapped_column(String(20), nullable=False, default="manual")
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    goal: Mapped[Goal] = relationship(back_populates="milestones")
