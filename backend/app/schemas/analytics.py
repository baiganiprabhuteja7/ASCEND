from datetime import date
from typing import Literal

from pydantic import BaseModel

ScheduleHealth = Literal["on_track", "at_risk", "overdue", "completed", "no_deadline"]


class AnalyticsSummaryStats(BaseModel):
    total_active_goals: int
    completed_goals: int
    archived_goals: int
    total_milestones: int
    completed_milestones: int
    milestone_completion_rate: int
    total_tasks: int
    completed_tasks: int
    overdue_tasks: int
    task_completion_rate: int
    total_estimated_minutes: int
    completed_estimated_minutes: int
    total_actual_minutes: int
    weekly_capacity_minutes: int
    current_week_allocated_minutes: int
    capacity_utilization_percent: int
    active_days_last_30: int
    current_streak_days: int
    on_time_completion_rate: int


class GoalAnalyticsBreakdown(BaseModel):
    goal_id: str
    title: str
    category: str
    priority: str
    status: str
    target_date: date | None = None
    total_milestones: int
    completed_milestones: int
    total_tasks: int
    completed_tasks: int
    progress_percent: int
    estimated_minutes: int
    actual_minutes: int
    schedule_health: ScheduleHealth


class WeeklyTrendPoint(BaseModel):
    week_start: date
    week_end: date
    tasks_completed: int
    estimated_minutes_completed: int
    actual_minutes_logged: int
    activity_events: int


class AnalyticsOverviewResponse(BaseModel):
    weeks: int
    timezone: str
    summary: AnalyticsSummaryStats
    goals: list[GoalAnalyticsBreakdown]
    weekly_trends: list[WeeklyTrendPoint]
    methodology_notes: list[str]
