from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import TrimmedStr, UUIDStr

JournalEntryType = Literal["daily", "weekly", "milestone", "lesson"]


class JournalEntryCreate(BaseModel):
    entry_type: JournalEntryType = "daily"
    title: TrimmedStr = Field(min_length=2, max_length=160)
    content: TrimmedStr = Field(min_length=1, max_length=8000)
    challenges_faced: TrimmedStr = Field(default="", max_length=4000)
    lessons_learned: TrimmedStr = Field(default="", max_length=4000)
    wins: TrimmedStr = Field(default="", max_length=4000)
    entry_date: date | None = None
    goal_id: UUIDStr | None = None


class JournalEntryUpdate(BaseModel):
    entry_type: JournalEntryType | None = None
    title: TrimmedStr | None = Field(default=None, min_length=2, max_length=160)
    content: TrimmedStr | None = Field(default=None, min_length=1, max_length=8000)
    challenges_faced: TrimmedStr | None = Field(default=None, max_length=4000)
    lessons_learned: TrimmedStr | None = Field(default=None, max_length=4000)
    wins: TrimmedStr | None = Field(default=None, max_length=4000)
    entry_date: date | None = None
    goal_id: UUIDStr | None = None


class JournalEntryRead(BaseModel):
    id: str
    user_id: str
    goal_id: str | None = None
    goal_title: str | None = None
    entry_type: JournalEntryType
    title: str
    content: str
    challenges_faced: str
    lessons_learned: str
    wins: str
    entry_date: date
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
