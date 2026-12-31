from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException, status

from app.models.goal import Goal
from app.models.task import Task

PRIORITY_RANK: dict[str, int] = {
    "critical": 4,
    "high": 3,
    "medium": 2,
    "low": 1,
}


@dataclass(frozen=True)
class ProgressMetrics:
    total_tasks: int
    completed_tasks: int
    in_progress_tasks: int
    overdue_tasks: int
    progress_percent: int
    estimated_minutes_total: int
    completed_estimated_minutes: int
    actual_minutes_total: int


def parse_uuid_or_404(raw_id: str, detail: str = "Resource not found") -> str:
    """Validate path UUID without disclosing whether non-matching resources exist."""
    try:
        return str(UUID(raw_id.strip()))
    except (ValueError, AttributeError) as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail) from error


def resolve_user_datetime(tz_name: str, now_utc: datetime | None = None) -> tuple[date, datetime]:
    """Return (local_date, local_datetime) in the user's configured IANA timezone."""
    base_utc = now_utc or datetime.now(timezone.utc)
    if base_utc.tzinfo is None:
        base_utc = base_utc.replace(tzinfo=timezone.utc)
    try:
        zone = ZoneInfo((tz_name or "UTC").strip() or "UTC")
    except (ZoneInfoNotFoundError, ValueError):
        zone = ZoneInfo("UTC")
    local_dt = base_utc.astimezone(zone)
    return local_dt.date(), local_dt


def compute_greeting(local_dt: datetime) -> str:
    hour = local_dt.hour
    if hour < 12:
        return "Good morning"
    if hour < 18:
        return "Good afternoon"
    return "Good evening"


def current_week_bounds(today: date) -> tuple[date, date]:
    """Return Monday..Sunday inclusive date bounds containing today."""
    week_start = today - timedelta(days=today.weekday())
    return week_start, week_start + timedelta(days=6)


def is_task_overdue(task: Task, today: date) -> bool:
    """Return True if an incomplete, non-archived task is past its scheduled or due date."""
    if task.status not in ("todo", "in_progress"):
        return False
    if task.due_date is not None and task.due_date < today:
        return True
    if task.scheduled_date is not None and task.scheduled_date < today:
        return True
    return False


def compute_progress_metrics(tasks: Iterable[Task], today: date) -> ProgressMetrics:
    """Compute non-archived progress metrics safely (0 tasks -> 0%, never ZeroDivisionError)."""
    active_tasks = [task for task in tasks if task.status != "archived"]
    total = len(active_tasks)
    if total == 0:
        return ProgressMetrics(
            total_tasks=0,
            completed_tasks=0,
            in_progress_tasks=0,
            overdue_tasks=0,
            progress_percent=0,
            estimated_minutes_total=0,
            completed_estimated_minutes=0,
            actual_minutes_total=0,
        )

    completed = sum(1 for task in active_tasks if task.status == "completed")
    in_progress = sum(1 for task in active_tasks if task.status == "in_progress")
    overdue = sum(1 for task in active_tasks if is_task_overdue(task, today))
    est_total = sum(task.estimated_minutes or 0 for task in active_tasks)
    est_completed = sum(
        task.estimated_minutes or 0 for task in active_tasks if task.status == "completed"
    )
    actual_total = sum(task.actual_minutes or 0 for task in active_tasks)
    percent = round((completed / total) * 100)

    return ProgressMetrics(
        total_tasks=total,
        completed_tasks=completed,
        in_progress_tasks=in_progress,
        overdue_tasks=overdue,
        progress_percent=percent,
        estimated_minutes_total=est_total,
        completed_estimated_minutes=est_completed,
        actual_minutes_total=actual_total,
    )


def reconcile_goal_status(goal: Goal, tasks: Sequence[Task]) -> str:
    """Derive coherent goal status from non-archived tasks without disturbing archived goals."""
    if goal.status == "archived":
        return "archived"

    active_tasks = [task for task in tasks if task.status != "archived"]
    if not active_tasks:
        return "not_started" if goal.status == "completed" else goal.status

    completed_count = sum(1 for task in active_tasks if task.status == "completed")
    if completed_count == len(active_tasks):
        return "completed"

    has_started = any(task.status in ("in_progress", "completed") for task in active_tasks)
    if has_started:
        return "in_progress"
    return "not_started"
