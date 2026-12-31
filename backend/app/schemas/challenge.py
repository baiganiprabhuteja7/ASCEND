from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import TrimmedStr, UUIDStr

ChallengeCategory = Literal["learn", "make", "connect"]
ParticipationStatus = Literal["active", "completed", "abandoned"]


class ChallengeStepItem(BaseModel):
    id: str
    title: str


class ChallengeParticipationRead(BaseModel):
    id: str
    challenge_id: str
    linked_goal_id: str | None = None
    linked_goal_title: str | None = None
    status: ParticipationStatus
    completed_step_ids: list[str]
    reflection_notes: str
    joined_at: datetime
    completed_at: datetime | None = None
    updated_at: datetime

    model_config = {"from_attributes": True}


class ChallengeWithParticipationRead(BaseModel):
    id: str
    slug: str
    category: ChallengeCategory
    title: str
    description: str
    difficulty: str
    duration_days: int
    steps: list[ChallengeStepItem]
    active_participation: ChallengeParticipationRead | None = None
    history: list[ChallengeParticipationRead]


class ChallengeJoinRequest(BaseModel):
    linked_goal_id: UUIDStr | None = None


class ChallengeParticipationUpdate(BaseModel):
    completed_step_ids: list[str] | None = None
    reflection_notes: TrimmedStr | None = Field(default=None, max_length=2000)
    status: ParticipationStatus | None = None
    linked_goal_id: UUIDStr | None = None
