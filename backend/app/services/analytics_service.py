from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import set_rls_context
from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.goal import Goal, Milestone
from app.models.task import Task
from app.repositories.profile_repository import ProfileRepository
from app.schemas.analytics import (
    AnalyticsOverviewResponse,
    AnalyticsSummaryStats,
    GoalAnalyticsBreakdown,
    ScheduleHealth,
    WeeklyTrendPoint,
)
from app.services.profile_service import ProfileService
from app.services.progress_utils import (
    compute_progress_metrics,
    current_week_bounds,
    resolve_user_datetime,
)


class AnalyticsService:
    """Computes real DB-derived growth analytics with zero fabricated metrics."""

    def __init__(self, profile_service: ProfileService | None = None) -> None:
        self.profile_service = profile_service or ProfileService(ProfileRepository())

    def get_overview(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        weeks: int = 8,
    ) -> AnalyticsOverviewResponse:
        profile = self.profile_service.get_or_initialize_profile(db, current_user)
        today, _ = resolve_user_datetime(profile.timezone)
        week_start, week_end = current_week_bounds(today)

        set_rls_context(db, current_user.id)
        goals = list(db.scalars(select(Goal).where(Goal.user_id == current_user.id)))
        milestones = list(
            db.scalars(
                select(Milestone).where(
                    Milestone.user_id == current_user.id,
                    Milestone.is_archived.is_(False),
                )
            )
        )
        tasks = list(db.scalars(select(Task).where(Task.user_id == current_user.id)))
        activities = list(
            db.scalars(select(ActivityRecord).where(ActivityRecord.user_id == current_user.id))
        )

        goal_map = {g.id: g for g in goals}
        tasks_by_goal: dict[str, list[Task]] = defaultdict(list)
        ms_by_goal: dict[str, list[Milestone]] = defaultdict(list)
        for task in tasks:
            tasks_by_goal[task.goal_id].append(task)
        for ms in milestones:
            if ms.goal_id in goal_map and goal_map[ms.goal_id].status != "archived":
                ms_by_goal[ms.goal_id].append(ms)

        active_goals = [g for g in goals if g.status in ("not_started", "in_progress")]
        completed_goals = [g for g in goals if g.status == "completed"]
        archived_goals = [g for g in goals if g.status == "archived"]

        non_archived_goal_ids = {g.id for g in goals if g.status != "archived"}
        active_tasks = [
            t for t in tasks if t.goal_id in non_archived_goal_ids and t.status != "archived"
        ]
        overall_metrics = compute_progress_metrics(active_tasks, today)

        # Milestone completion counts (milestones with >=1 task where all tasks completed)
        total_milestones = 0
        completed_milestones = 0
        for ms in milestones:
            if ms.goal_id not in non_archived_goal_ids:
                continue
            total_milestones += 1
            ms_tasks = [t for t in tasks_by_goal.get(ms.goal_id, []) if t.milestone_id == ms.id and t.status != "archived"]
            if ms_tasks and all(t.status == "completed" for t in ms_tasks):
                completed_milestones += 1

        milestone_completion_rate = (
            round((completed_milestones / total_milestones) * 100) if total_milestones > 0 else 0
        )

        # Weekly capacity utilization
        if profile.capacity_mode in ("cross_goal", "global"):
            weekly_capacity_minutes = max(1, profile.default_weekly_hours) * 60
        else:
            weekly_capacity_minutes = (
                sum(g.weekly_available_hours for g in active_goals) or profile.default_weekly_hours
            ) * 60

        current_week_allocated = sum(
            (t.estimated_minutes or 30)
            for t in active_tasks
            if t.scheduled_date is not None and week_start <= t.scheduled_date <= week_end
        )
        capacity_utilization_percent = (
            min(200, round((current_week_allocated / weekly_capacity_minutes) * 100))
            if weekly_capacity_minutes > 0
            else 0
        )

        # Consistency: active days in last 30 days & current streak (from completed tasks + activity records)
        active_dates: set[date] = set()
        for t in active_tasks:
            if t.completed_at is not None:
                _, comp_dt = resolve_user_datetime(profile.timezone, t.completed_at)
                active_dates.add(comp_dt.date())
        for act in activities:
            _, act_dt = resolve_user_datetime(profile.timezone, act.occurred_at)
            active_dates.add(act_dt.date())

        thirty_days_ago = today - timedelta(days=29)
        active_days_last_30 = sum(1 for d in active_dates if thirty_days_ago <= d <= today)

        streak = 0
        cursor_day = today
        if cursor_day not in active_dates and (today - timedelta(days=1)) in active_dates:
            cursor_day = today - timedelta(days=1)
        while cursor_day in active_dates:
            streak += 1
            cursor_day -= timedelta(days=1)

        # On-time completion rate for completed tasks with a due_date
        completed_with_due = [
            t for t in active_tasks if t.status == "completed" and t.due_date is not None and t.completed_at is not None
        ]
        on_time_count = 0
        for t in completed_with_due:
            assert t.completed_at is not None and t.due_date is not None
            _, comp_dt = resolve_user_datetime(profile.timezone, t.completed_at)
            if comp_dt.date() <= t.due_date:
                on_time_count += 1
        on_time_completion_rate = (
            round((on_time_count / len(completed_with_due)) * 100) if completed_with_due else 100
        )

        # Per-goal breakdown & schedule health
        goal_breakdowns: list[GoalAnalyticsBreakdown] = []
        for g in goals:
            if g.status == "archived":
                continue
            g_tasks = [t for t in tasks_by_goal.get(g.id, []) if t.status != "archived"]
            g_metrics = compute_progress_metrics(g_tasks, today)
            g_ms = ms_by_goal.get(g.id, [])
            g_ms_completed = 0
            for ms in g_ms:
                m_tasks = [t for t in g_tasks if t.milestone_id == ms.id]
                if m_tasks and all(t.status == "completed" for t in m_tasks):
                    g_ms_completed += 1

            if g.status == "completed":
                health: ScheduleHealth = "completed"
            elif g_metrics.overdue_tasks > 0 or (g.target_date is not None and g.target_date < today):
                health = "overdue"
            elif g.target_date is None:
                health = "no_deadline"
            elif g.target_date <= today + timedelta(days=7) and g_metrics.progress_percent < 70:
                health = "at_risk"
            else:
                health = "on_track"

            goal_breakdowns.append(
                GoalAnalyticsBreakdown(
                    goal_id=g.id,
                    title=g.title,
                    category=g.category,
                    priority=g.priority,
                    status=g.status,
                    target_date=g.target_date,
                    total_milestones=len(g_ms),
                    completed_milestones=g_ms_completed,
                    total_tasks=g_metrics.total_tasks,
                    completed_tasks=g_metrics.completed_tasks,
                    progress_percent=g_metrics.progress_percent,
                    estimated_minutes=g_metrics.estimated_minutes_total,
                    actual_minutes=g_metrics.actual_minutes_total,
                    schedule_health=health,
                )
            )

        # Weekly trend series (chronological oldest -> current week)
        weekly_trends: list[WeeklyTrendPoint] = []
        for offset in range(weeks - 1, -1, -1):
            ws = week_start - timedelta(days=7 * offset)
            we = ws + timedelta(days=6)
            completed_in_week = []
            for t in active_tasks:
                if t.status == "completed" and t.completed_at is not None:
                    _, cdt = resolve_user_datetime(profile.timezone, t.completed_at)
                    if ws <= cdt.date() <= we:
                        completed_in_week.append(t)
            act_count = 0
            for act in activities:
                _, adt = resolve_user_datetime(profile.timezone, act.occurred_at)
                if ws <= adt.date() <= we:
                    act_count += 1
            weekly_trends.append(
                WeeklyTrendPoint(
                    week_start=ws,
                    week_end=we,
                    tasks_completed=len(completed_in_week),
                    estimated_minutes_completed=sum(t.estimated_minutes or 0 for t in completed_in_week),
                    actual_minutes_logged=sum(t.actual_minutes or 0 for t in completed_in_week),
                    activity_events=act_count,
                )
            )

        methodology_notes = [
            "Task completion rate = completed non-archived tasks / total non-archived tasks across non-archived goals.",
            "Milestone completion = active milestones with >=1 task where all non-archived tasks are completed.",
            "On-time rate = completed tasks finished on or before due_date (tasks without due_date are excluded).",
            "Capacity utilization = scheduled non-archived task minutes in the current ISO week / weekly available minutes.",
        ]

        return AnalyticsOverviewResponse(
            weeks=weeks,
            timezone=profile.timezone,
            summary=AnalyticsSummaryStats(
                total_active_goals=len(active_goals),
                completed_goals=len(completed_goals),
                archived_goals=len(archived_goals),
                total_milestones=total_milestones,
                completed_milestones=completed_milestones,
                milestone_completion_rate=milestone_completion_rate,
                total_tasks=overall_metrics.total_tasks,
                completed_tasks=overall_metrics.completed_tasks,
                overdue_tasks=overall_metrics.overdue_tasks,
                task_completion_rate=overall_metrics.progress_percent,
                total_estimated_minutes=overall_metrics.estimated_minutes_total,
                completed_estimated_minutes=overall_metrics.completed_estimated_minutes,
                total_actual_minutes=overall_metrics.actual_minutes_total,
                weekly_capacity_minutes=weekly_capacity_minutes,
                current_week_allocated_minutes=current_week_allocated,
                capacity_utilization_percent=capacity_utilization_percent,
                active_days_last_30=active_days_last_30,
                current_streak_days=streak,
                on_time_completion_rate=on_time_completion_rate,
            ),
            goals=goal_breakdowns,
            weekly_trends=weekly_trends,
            methodology_notes=methodology_notes,
        )
