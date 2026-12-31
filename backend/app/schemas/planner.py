from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.goal import GoalPriority, MilestoneRead, TaskInlineRead
from app.schemas.task import TaskPriority

PlannerScale = Literal["day", "week", "month", "agenda"]
CapacityMode = Literal["per_goal", "cross_goal"]


class PlanGenerateRequest(BaseModel):
    confirm_replace: bool = False
    preview_only: bool = False
    allow_conflicts: bool = False
    capacity_mode_override: CapacityMode | None = None


class PlanConflictItem(BaseModel):
    code: str
    severity: Literal["error", "warning"]
    message: str
    week_start: date | None = None
    task_title: str | None = None


class PlannedMilestonePreview(BaseModel):
    id: str | None = None
    title: str
    description: str
    sequence: int
    target_date: date | None = None
    origin: Literal["manual", "rule_engine"]
    action: Literal["create", "preserve"]


class PlannedTaskPreview(BaseModel):
    id: str | None = None
    milestone_title: str | None = None
    title: str
    description: str
    priority: TaskPriority
    estimated_minutes: int
    scheduled_date: date | None = None
    due_date: date | None = None
    completion_criteria: str
    depends_on_title: str | None = None
    origin: Literal["manual", "rule_engine"]
    action: Literal["create", "preserve", "archive", "unscheduled"]
    reason: str


class WeekCapacityBreakdown(BaseModel):
    week_start: date
    week_end: date
    available_minutes: int
    preserved_minutes: int
    newly_allocated_minutes: int
    remaining_minutes: int
    is_overloaded: bool


class PlanRevisionRead(BaseModel):
    id: str
    goal_id: str
    version: int
    mode: str
    is_active: bool
    weekly_hours_snapshot: int
    target_date_snapshot: date | None = None
    rule_pack_key: str | None = None
    summary: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PlanDiffSummary(BaseModel):
    preserved_completed_count: int
    preserved_manual_count: int
    archived_generated_count: int
    created_tasks_count: int
    unscheduled_tasks_count: int


class PlanGenerateResponse(BaseModel):
    goal_id: str
    preview_only: bool
    rule_pack_key: str
    summary: str
    requires_confirmation: bool
    revision: PlanRevisionRead | None = None
    conflicts: list[PlanConflictItem]
    diff: PlanDiffSummary
    weekly_breakdown: list[WeekCapacityBreakdown]
    milestones: list[PlannedMilestonePreview]
    tasks: list[PlannedTaskPreview]


class GoalPlanRead(BaseModel):
    goal_id: str
    active_revision: PlanRevisionRead | None = None
    revisions: list[PlanRevisionRead]
    milestones: list[MilestoneRead]
    tasks: list[TaskInlineRead]
    unassigned_tasks: list[TaskInlineRead]
    next_action: TaskInlineRead | None = None


class PlannerDaySummary(BaseModel):
    date: date
    allocated_minutes: int
    task_count: int
    is_overloaded: bool


class PlannerGoalWorkload(BaseModel):
    goal_id: str
    goal_title: str
    priority: GoalPriority
    task_count: int
    allocated_minutes: int


class PlannerResponse(BaseModel):
    scale: PlannerScale
    anchor_date: date
    range_start: date
    range_end: date
    week_start: date
    week_end: date
    timezone: str
    capacity_mode: CapacityMode
    weekly_available_minutes: int
    weekly_allocated_minutes: int
    weekly_remaining_minutes: int
    is_week_overloaded: bool
    days: list[PlannerDaySummary]
    scheduled_tasks: list[TaskInlineRead]
    overdue_tasks: list[TaskInlineRead]
    unscheduled_tasks: list[TaskInlineRead]
    milestones: list[MilestoneRead]
    goal_distribution: list[PlannerGoalWorkload]
