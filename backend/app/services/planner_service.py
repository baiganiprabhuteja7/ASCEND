from __future__ import annotations

import calendar
from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import set_rls_context
from app.core.security import AuthenticatedUser
from app.models.goal import Goal, Milestone
from app.models.task import Task
from app.repositories.profile_repository import ProfileRepository
from app.schemas.goal import MilestoneRead, TaskInlineRead
from app.schemas.planner import (
    CapacityMode,
    PlannerDaySummary,
    PlannerGoalWorkload,
    PlannerResponse,
    PlannerScale,
)
from app.services.goal_service import hydrate_task_inline
from app.services.profile_service import ProfileService
from app.services.progress_utils import current_week_bounds, is_task_overdue, resolve_user_datetime


class PlannerService:
    """Provides Day/Week/Month/Agenda calendar views and deterministic slot finding."""

    def __init__(self, profile_service: ProfileService | None = None) -> None:
        self.profile_service = profile_service or ProfileService(ProfileRepository())

    def get_planner(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        scale: PlannerScale = "week",
        anchor: date | None = None,
    ) -> PlannerResponse:
        profile = self.profile_service.get_or_initialize_profile(db, current_user)
        today, _ = resolve_user_datetime(profile.timezone)
        anchor_date = anchor or today
        week_start, week_end = current_week_bounds(anchor_date)

        if scale == "day":
            range_start, range_end = anchor_date, anchor_date
        elif scale == "week":
            range_start, range_end = week_start, week_end
        elif scale == "month":
            first_day = anchor_date.replace(day=1)
            last_dom = calendar.monthrange(anchor_date.year, anchor_date.month)[1]
            last_day = anchor_date.replace(day=last_dom)
            range_start, _ = current_week_bounds(first_day)
            _, range_end = current_week_bounds(last_day)
        else:  # agenda
            range_start = anchor_date
            range_end = anchor_date + timedelta(days=13)

        set_rls_context(db, current_user.id)
        goals = list(
            db.scalars(
                select(Goal).where(Goal.user_id == current_user.id, Goal.status != "archived")
            )
        )
        goal_map = {g.id: g for g in goals}
        milestones = list(
            db.scalars(
                select(Milestone).where(
                    Milestone.user_id == current_user.id,
                    Milestone.is_archived.is_(False),
                )
            )
        )
        ms_map = {m.id: m for m in milestones}
        tasks = list(
            db.scalars(
                select(Task).where(Task.user_id == current_user.id, Task.status != "archived")
            )
        )
        task_title_map = {t.id: t.title for t in tasks}

        cap_mode: CapacityMode = (
            "cross_goal" if profile.capacity_mode in ("cross_goal", "global") else "per_goal"
        )
        if cap_mode == "cross_goal":
            weekly_available_minutes = max(1, profile.default_weekly_hours) * 60
        else:
            summed_goal_hours = sum(g.weekly_available_hours for g in goals)
            weekly_available_minutes = max(1, summed_goal_hours or profile.default_weekly_hours) * 60

        daily_budget = max(30, int(round(weekly_available_minutes / 5)))

        scheduled_in_range: list[TaskInlineRead] = []
        overdue_list: list[TaskInlineRead] = []
        unscheduled_list: list[TaskInlineRead] = []

        day_minutes: dict[date, int] = defaultdict(int)
        day_counts: dict[date, int] = defaultdict(int)
        weekly_allocated_minutes = 0
        goal_minutes: dict[str, int] = defaultdict(int)
        goal_counts: dict[str, int] = defaultdict(int)

        for task in tasks:
            goal = goal_map.get(task.goal_id)
            if goal is None:
                continue
            inline = hydrate_task_inline(
                task,
                goal_title=goal.title,
                milestone_title=ms_map[task.milestone_id].title if task.milestone_id in ms_map else None,
                depends_on_title=task_title_map.get(task.depends_on_task_id) if task.depends_on_task_id else None,
                today=today,
            )
            mins = task.estimated_minutes or 30

            if task.scheduled_date is None and task.status != "completed":
                unscheduled_list.append(inline)

            if is_task_overdue(task, today):
                overdue_list.append(inline)

            if task.scheduled_date is not None:
                if week_start <= task.scheduled_date <= week_end:
                    weekly_allocated_minutes += mins
                    goal_minutes[goal.id] += mins
                    goal_counts[goal.id] += 1
                if range_start <= task.scheduled_date <= range_end:
                    scheduled_in_range.append(inline)
                    day_minutes[task.scheduled_date] += mins
                    day_counts[task.scheduled_date] += 1

        days: list[PlannerDaySummary] = []
        cursor = range_start
        while cursor <= range_end:
            mins = day_minutes.get(cursor, 0)
            days.append(
                PlannerDaySummary(
                    date=cursor,
                    allocated_minutes=mins,
                    task_count=day_counts.get(cursor, 0),
                    is_overloaded=mins > daily_budget,
                )
            )
            cursor += timedelta(days=1)

        milestones_in_range = [
            MilestoneRead.model_validate(m)
            for m in milestones
            if m.goal_id in goal_map
            and m.target_date is not None
            and range_start <= m.target_date <= range_end
        ]

        goal_distribution = [
            PlannerGoalWorkload(
                goal_id=gid,
                goal_title=goal_map[gid].title,
                priority=goal_map[gid].priority,  # type: ignore[arg-type]
                task_count=goal_counts[gid],
                allocated_minutes=goal_minutes[gid],
            )
            for gid in goal_counts
        ]
        goal_distribution.sort(key=lambda item: item.allocated_minutes, reverse=True)

        scheduled_in_range.sort(key=lambda item: (item.scheduled_date or anchor_date, item.title.lower()))
        overdue_list.sort(key=lambda item: (item.due_date or item.scheduled_date or today, item.title.lower()))

        return PlannerResponse(
            scale=scale,
            anchor_date=anchor_date,
            range_start=range_start,
            range_end=range_end,
            week_start=week_start,
            week_end=week_end,
            timezone=profile.timezone,
            capacity_mode=cap_mode,
            weekly_available_minutes=weekly_available_minutes,
            weekly_allocated_minutes=weekly_allocated_minutes,
            weekly_remaining_minutes=max(0, weekly_available_minutes - weekly_allocated_minutes),
            is_week_overloaded=weekly_allocated_minutes > weekly_available_minutes,
            days=days,
            scheduled_tasks=scheduled_in_range,
            overdue_tasks=overdue_list,
            unscheduled_tasks=unscheduled_list,
            milestones=milestones_in_range,
            goal_distribution=goal_distribution,
        )

    def find_next_available_slot(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        task: Task,
        goal: Goal,
        start_from: date,
    ) -> date:
        """Deterministically find the earliest date >= start_from respecting weekly capacity & prerequisite."""
        profile = self.profile_service.get_or_initialize_profile(db, current_user)
        set_rls_context(db, current_user.id)

        earliest = start_from
        if task.depends_on_task_id:
            dep = db.scalar(
                select(Task).where(
                    Task.id == task.depends_on_task_id,
                    Task.user_id == current_user.id,
                )
            )
            if dep is not None and dep.scheduled_date is not None and dep.scheduled_date > earliest:
                earliest = dep.scheduled_date

        cap_mode = "cross_goal" if profile.capacity_mode in ("cross_goal", "global") else "per_goal"
        if cap_mode == "cross_goal":
            budget_mins = max(1, profile.default_weekly_hours) * 60
            active_tasks = list(
                db.scalars(
                    select(Task).where(
                        Task.user_id == current_user.id,
                        Task.id != task.id,
                        Task.status.notin_(["completed", "archived"]),
                        Task.scheduled_date.is_not(None),
                    )
                )
            )
        else:
            budget_mins = max(1, goal.weekly_available_hours) * 60
            active_tasks = list(
                db.scalars(
                    select(Task).where(
                        Task.user_id == current_user.id,
                        Task.goal_id == goal.id,
                        Task.id != task.id,
                        Task.status.notin_(["completed", "archived"]),
                        Task.scheduled_date.is_not(None),
                    )
                )
            )

        load_by_week: dict[date, int] = defaultdict(int)
        for item in active_tasks:
            if item.scheduled_date is not None:
                ws, _ = current_week_bounds(item.scheduled_date)
                load_by_week[ws] += item.estimated_minutes or 30

        needed = task.estimated_minutes or 30
        ws0, _ = current_week_bounds(earliest)
        for offset_weeks in range(0, 16):
            ws = ws0 + timedelta(days=7 * offset_weeks)
            if load_by_week[ws] + needed <= budget_mins:
                return max(ws, earliest)

        return earliest
