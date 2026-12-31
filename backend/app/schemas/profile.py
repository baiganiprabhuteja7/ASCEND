from datetime import datetime
from typing import Literal, Self
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.common import ORMModel, TrimmedStr


class ProfileRead(ORMModel):
    id: str
    full_name: str
    email: str
    timezone: str
    theme: Literal["dark", "light"]
    default_weekly_hours: int
    default_skill_level: str
    preferred_learning_style: str
    learning_interests: list[str]
    growth_objectives: str
    default_constraints: str
    capacity_mode: Literal["per_goal", "global"]
    onboarding_step: int
    onboarding_completed: bool
    created_at: datetime
    updated_at: datetime


def _validate_timezone(value: str) -> str:
    if value == "UTC":
        return "UTC"
    try:
        ZoneInfo(value)
    except ZoneInfoNotFoundError as error:
        raise ValueError("Unsupported IANA timezone identifier") from error
    return value


def _normalize_interests(items: list[str]) -> list[str]:
    seen: set[str] = set()
    normalized: list[str] = []
    for raw in items:
        cleaned = " ".join(raw.split())
        if not cleaned:
            continue
        if len(cleaned) > 60:
            raise ValueError("Each learning interest must be at most 60 characters")
        key = cleaned.casefold()
        if key not in seen:
            seen.add(key)
            normalized.append(cleaned)
    return normalized[:15]


class ProfileUpdate(BaseModel):
    full_name: TrimmedStr | None = Field(default=None, min_length=2, max_length=120)
    timezone: TrimmedStr | None = Field(default=None, min_length=1, max_length=64)
    theme: Literal["dark", "light"] | None = None
    default_weekly_hours: int | None = Field(default=None, ge=1, le=168)
    default_skill_level: TrimmedStr | None = Field(default=None, min_length=1, max_length=40)
    preferred_learning_style: TrimmedStr | None = Field(default=None, min_length=1, max_length=60)
    learning_interests: list[str] | None = None
    growth_objectives: TrimmedStr | None = Field(default=None, max_length=1000)
    default_constraints: TrimmedStr | None = Field(default=None, max_length=2000)
    capacity_mode: Literal["per_goal", "global"] | None = None
    onboarding_step: int | None = Field(default=None, ge=1, le=4)

    @field_validator("timezone")
    @classmethod
    def check_timezone(cls, value: str | None) -> str | None:
        return _validate_timezone(value) if value is not None else None

    @field_validator("learning_interests")
    @classmethod
    def check_interests(cls, value: list[str] | None) -> list[str] | None:
        return _normalize_interests(value) if value is not None else None

    @model_validator(mode="after")
    def reject_null_for_non_nullable(self) -> Self:
        non_nullable = {
            "full_name",
            "timezone",
            "theme",
            "default_weekly_hours",
            "default_skill_level",
            "preferred_learning_style",
            "learning_interests",
            "growth_objectives",
            "default_constraints",
            "capacity_mode",
            "onboarding_step",
        }
        if any(field in self.model_fields_set and getattr(self, field) is None for field in non_nullable):
            raise ValueError("Profile fields cannot be set to null")
        return self


class OnboardingCompleteRequest(BaseModel):
    full_name: TrimmedStr | None = Field(default=None, min_length=2, max_length=120)
    timezone: TrimmedStr = Field(default="UTC", min_length=1, max_length=64)
    learning_interests: list[str] = Field(default_factory=list)
    growth_objectives: TrimmedStr = Field(default="", max_length=1000)
    default_weekly_hours: int = Field(default=5, ge=1, le=168)
    preferred_learning_style: TrimmedStr = Field(default="mixed", min_length=1, max_length=60)
    theme: Literal["dark", "light"] = "dark"

    @field_validator("timezone")
    @classmethod
    def check_timezone(cls, value: str) -> str:
        return _validate_timezone(value)

    @field_validator("learning_interests")
    @classmethod
    def check_interests(cls, value: list[str]) -> list[str]:
        return _normalize_interests(value)
