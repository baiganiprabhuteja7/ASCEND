from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.activity import ActivityRecordRead
from app.schemas.common import ORMModel, TrimmedStr

GoalPriority = Literal["low", "medium", "high", "critical"]
GoalStatus = Literal["not_started", "in_progress", "completed", "archived"]
GoalSortField = Literal["updated_at", "created_at", "target_date", "progress", "priority"]
SortDirection = Literal["asc", "desc"]


class GoalCreate(BaseModel):
    title: TrimmedStr = Field(min_length=3, max_length=120)
    description: TrimmedStr = Field(default="", max_length=2000)
    category: TrimmedStr = Field(default="other", min_length=2, max_length=40)
    priority: GoalPriority = "medium"
    skill_level: TrimmedStr = Field(default="beginner", min_length=2, max_length=40)
    target_date: date | None = None
    weekly_available_hours: int = Field(default=5, ge=1, le=168)
    learning_preferences: TrimmedStr = Field(default="mixed", min_length=2, max_length=120)
    learning_constraints: TrimmedStr = Field(default="", max_length=1000)


class GoalUpdate(BaseModel):
    title: TrimmedStr | None = Field(default=None, min_length=3, max_length=120)
    description: TrimmedStr | None = Field(default=None, max_length=2000)
    category: TrimmedStr | None = Field(default=None, min_length=2, max_length=40)
    priority: GoalPriority | None = None
    skill_level: TrimmedStr | None = Field(default=None, min_length=2, max_length=40)
    target_date: date | None = None
    weekly_available_hours: int | None = Field(default=None, ge=1, le=168)
    learning_preferences: TrimmedStr | None = Field(default=None, min_length=2, max_length=120)
    learning_constraints: TrimmedStr | None = Field(default=None, max_length=1000)
    status: Literal["not_started", "in_progress", "completed"] | None = None


class GoalProgressSummary(BaseModel):
    total_tasks: int = 0
    completed_tasks: int = 0
    in_progress_tasks: int = 0
    overdue_tasks: int = 0
    progress_percent: int = 0
    estimated_minutes_total: int = 0
    completed_estimated_minutes: int = 0
    actual_minutes_total: int = 0
    milestone_count: int = 0


class GoalRead(ORMModel):
    id: str
    user_id: str
    title: str
    description: str
    category: str
    priority: GoalPriority
    status: GoalStatus
    skill_level: str
    target_date: date | None
    weekly_available_hours: int
    learning_preferences: str
    learning_constraints: str
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime
    total_tasks: int = 0
    completed_tasks: int = 0
    in_progress_tasks: int = 0
    overdue_tasks: int = 0
    progress_percent: int = 0
    estimated_minutes_total: int = 0
    completed_estimated_minutes: int = 0
    actual_minutes_total: int = 0
    milestone_count: int = 0


class MilestoneCreate(BaseModel):
    title: TrimmedStr = Field(min_length=2, max_length=160)
    description: TrimmedStr = Field(default="", max_length=1000)
    sequence: int | None = Field(default=None, ge=1, le=1000)
    target_date: date | None = None


class MilestoneUpdate(BaseModel):
    title: TrimmedStr | None = Field(default=None, min_length=2, max_length=160)
    description: TrimmedStr | None = Field(default=None, max_length=1000)
    sequence: int | None = Field(default=None, ge=1, le=1000)
    target_date: date | None = None


class MilestoneReorderRequest(BaseModel):
    milestone_ids: list[str] = Field(min_length=1, max_length=200)


class MilestoneRead(ORMModel):
    id: str
    goal_id: str
    user_id: str
    plan_revision_id: str | None
    title: str
    description: str
    sequence: int
    target_date: date | None
    origin: Literal["manual", "rule_engine"]
    is_archived: bool
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime
    total_tasks: int = 0
    completed_tasks: int = 0
    progress_percent: int = 0
    estimated_minutes_total: int = 0


class PlanRevisionSummary(ORMModel):
    id: str
    version: int
    mode: Literal["rule_engine", "manual"]
    is_active: bool
    summary: str
    created_at: datetime


class TaskInlineRead(ORMModel):
    id: str
    goal_id: str
    user_id: str
    milestone_id: str | None
    plan_revision_id: str | None
    depends_on_task_id: str | None
    title: str
    description: str
    priority: Literal["low", "medium", "high"]
    status: Literal["todo", "in_progress", "completed", "archived"]
    origin: Literal["manual", "rule_engine"]
    scheduled_date: date | None
    due_date: date | None
    estimated_minutes: int | None
    actual_minutes: int | None
    completion_criteria: str | None
    completed_at: datetime | None
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime
    goal_title: str = ""
    milestone_title: str | None = None
    depends_on_title: str | None = None
    is_overdue: bool = False


class GoalWorkspaceRead(BaseModel):
    goal: GoalRead
    milestones: list[MilestoneRead]
    tasks: list[TaskInlineRead]
    recent_activity: list[ActivityRecordRead]
    active_plan_revision: PlanRevisionSummary | None = None
