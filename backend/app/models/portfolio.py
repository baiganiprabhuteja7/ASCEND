from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.profile import new_uuid, utc_now


class Skill(Base):
    __tablename__ = "skills"
    __table_args__ = (
        CheckConstraint("char_length(btrim(name)) >= 2", name="ck_skills_name_len"),
        CheckConstraint(
            "proficiency IN ('exploring', 'practicing', 'proficient', 'advanced')",
            name="ck_skills_proficiency",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="general")
    proficiency: Mapped[str] = mapped_column(String(24), nullable=False, default="exploring")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class GoalSkill(Base):
    __tablename__ = "goal_skills"

    goal_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("goals.id", ondelete="CASCADE"),
        primary_key=True,
    )
    skill_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("skills.id", ondelete="CASCADE"),
        primary_key=True,
    )
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class Contribution(Base):
    __tablename__ = "contributions"
    __table_args__ = (
        CheckConstraint("char_length(btrim(title)) >= 3", name="ck_contributions_title_len"),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    goal_id: Mapped[str | None] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("goals.id", ondelete="SET NULL"),
        nullable=True,
    )
    skill_id: Mapped[str | None] = mapped_column(
        Uuid(as_uuid=False),
        ForeignKey("skills.id", ondelete="SET NULL"),
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="other")
    impact_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    evidence_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    occurred_on: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
