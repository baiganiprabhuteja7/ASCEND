from datetime import date, datetime
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import TrimmedStr, UUIDStr

SkillProficiency = Literal["exploring", "practicing", "proficient", "advanced"]


def _validate_http_url(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise ValueError("Evidence URL must start with http:// or https:// and include a valid host.")
    return cleaned


class SkillCreate(BaseModel):
    name: TrimmedStr = Field(min_length=2, max_length=80)
    category: TrimmedStr = Field(default="general", min_length=2, max_length=40)
    proficiency: SkillProficiency = "exploring"


class SkillUpdate(BaseModel):
    name: TrimmedStr | None = Field(default=None, min_length=2, max_length=80)
    category: TrimmedStr | None = Field(default=None, min_length=2, max_length=40)
    proficiency: SkillProficiency | None = None


class SkillRead(BaseModel):
    id: str
    user_id: str
    name: str
    category: str
    proficiency: SkillProficiency
    linked_goals_count: int = 0
    contributions_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class GoalSkillAttachRequest(BaseModel):
    skill_id: UUIDStr


class ContributionCreate(BaseModel):
    title: TrimmedStr = Field(min_length=3, max_length=160)
    description: TrimmedStr = Field(default="", max_length=4000)
    category: TrimmedStr = Field(default="project", min_length=2, max_length=40)
    impact_summary: TrimmedStr = Field(default="", max_length=2000)
    evidence_url: str | None = Field(default=None, max_length=2048)
    occurred_on: date | None = None
    goal_id: UUIDStr | None = None
    skill_id: UUIDStr | None = None

    @field_validator("evidence_url")
    @classmethod
    def check_evidence_url(cls, value: str | None) -> str | None:
        return _validate_http_url(value)


class ContributionUpdate(BaseModel):
    title: TrimmedStr | None = Field(default=None, min_length=3, max_length=160)
    description: TrimmedStr | None = Field(default=None, max_length=4000)
    category: TrimmedStr | None = Field(default=None, min_length=2, max_length=40)
    impact_summary: TrimmedStr | None = Field(default=None, max_length=2000)
    evidence_url: str | None = Field(default=None, max_length=2048)
    occurred_on: date | None = None
    goal_id: UUIDStr | None = None
    skill_id: UUIDStr | None = None

    @field_validator("evidence_url")
    @classmethod
    def check_evidence_url(cls, value: str | None) -> str | None:
        return _validate_http_url(value)


class ContributionRead(BaseModel):
    id: str
    user_id: str
    goal_id: str | None = None
    goal_title: str | None = None
    skill_id: str | None = None
    skill_name: str | None = None
    title: str
    description: str
    category: str
    impact_summary: str
    evidence_url: str | None = None
    occurred_on: date
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class CompletedGoalShowcase(BaseModel):
    id: str
    title: str
    category: str
    priority: str
    target_date: date | None = None
    updated_at: datetime
    linked_skills: list[str]


class PortfolioSummaryRead(BaseModel):
    skills: list[SkillRead]
    contributions: list[ContributionRead]
    completed_goals: list[CompletedGoalShowcase]
    total_skills: int
    total_contributions: int
    total_completed_goals: int
