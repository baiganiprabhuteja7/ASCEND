from datetime import date
from typing import Literal

from pydantic import BaseModel

from app.schemas.activity import ActivityRecordRead
from app.schemas.goal import GoalRead, TaskInlineRead


class DashboardStats(BaseModel):
    active_goals_count: int = 0
    completed_goals_count: int = 0
    archived_goals_count: int = 0
    total_non_archived_tasks: int = 0
    completed_tasks_count: int = 0
    today_tasks_count: int = 0
    overdue_tasks_count: int = 0
    weekly_completed_tasks: int = 0
    weekly_total_tasks: int = 0
    weekly_available_minutes: int = 0
    weekly_allocated_minutes: int = 0
    overall_progress_percent: int = 0


class DashboardDeadlineItem(BaseModel):
    entity_type: Literal["goal", "task"]
    entity_id: str
    goal_id: str
    title: str
    subtitle: str
    due_date: date
    priority: str
    status: str


class DashboardSummaryRead(BaseModel):
    full_name: str
    timezone: str
    current_date: date
    greeting: str
    stats: DashboardStats
    active_goals: list[GoalRead]
    completed_goals: list[GoalRead]
    today_tasks: list[TaskInlineRead]
    overdue_tasks: list[TaskInlineRead]
    upcoming_deadlines: list[DashboardDeadlineItem]
    recent_activity: list[ActivityRecordRead]
