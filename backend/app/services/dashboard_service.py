from collections import defaultdict
from datetime import timedelta

from sqlalchemy.orm import Session

from app.core.security import AuthenticatedUser
from app.models.goal import Milestone
from app.models.task import Task
from app.repositories.activity_repository import ActivityRepository
from app.repositories.goal_repository import GoalRepository
from app.repositories.profile_repository import ProfileRepository
from app.repositories.task_repository import TaskRepository
from app.schemas.activity import ActivityRecordRead
from app.schemas.dashboard import DashboardDeadlineItem, DashboardStats, DashboardSummaryRead
from app.services.goal_service import hydrate_goal_read, hydrate_task_inline
from app.services.profile_service import ProfileService
from app.services.progress_utils import (
    compute_greeting,
    compute_progress_metrics,
    current_week_bounds,
    is_task_overdue,
    resolve_user_datetime,
)


class DashboardService:
    def __init__(
        self,
        profile_service: ProfileService | None = None,
        goal_repo: GoalRepository | None = None,
        task_repo: TaskRepository | None = None,
        activity_repo: ActivityRepository | None = None,
    ) -> None:
        self.profile_service = profile_service or ProfileService(ProfileRepository())
        self.goal_repo = goal_repo or GoalRepository()
        self.task_repo = task_repo or TaskRepository()
        self.activity_repo = activity_repo or ActivityRepository()

    def get_summary(
        self,
        db: Session,
        current_user: AuthenticatedUser,
    ) -> DashboardSummaryRead:
        profile = self.profile_service.get_or_initialize_profile(db, current_user)
        user_today, local_dt = resolve_user_datetime(profile.timezone)
        greeting = compute_greeting(local_dt)
        week_start, week_end = current_week_bounds(user_today)
        horizon_end = user_today + timedelta(days=14)

        all_goals = self.goal_repo.list_all(db, user_id=current_user.id, include_archived=True)
        active_goals = [g for g in all_goals if g.status in ("not_started", "in_progress")]
        completed_goals = [g for g in all_goals if g.status == "completed"]
        archived_goals = [g for g in all_goals if g.status == "archived"]

        non_archived_goals = active_goals + completed_goals
        non_archived_goal_ids = [g.id for g in non_archived_goals]
        goal_titles = {g.id: g.title for g in non_archived_goals}

        all_tasks = self.task_repo.list_for_user(
            db, user_id=current_user.id, include_archived_goals=False
        )
        milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=non_archived_goal_ids
        )
        activities, _ = self.activity_repo.list_recent(db, user_id=current_user.id, limit=12, offset=0)

        tasks_by_goal: dict[str, list[Task]] = defaultdict(list)
        for task in all_tasks:
            tasks_by_goal[task.goal_id].append(task)
        milestones_by_goal: dict[str, list[Milestone]] = defaultdict(list)
        milestone_titles: dict[str, str] = {}
        for milestone in milestones:
            milestones_by_goal[milestone.goal_id].append(milestone)
            milestone_titles[milestone.id] = milestone.title
        task_titles = {t.id: t.title for t in all_tasks}

        non_archived_tasks = [t for t in all_tasks if t.status != "archived"]
        overall_metrics = compute_progress_metrics(non_archived_tasks, user_today)

        today_task_models = [t for t in non_archived_tasks if t.scheduled_date == user_today]
        overdue_task_models = [t for t in non_archived_tasks if is_task_overdue(t, user_today)]

        week_tasks = [
            t
            for t in non_archived_tasks
            if (anchor := (t.scheduled_date or t.due_date)) is not None
            and week_start <= anchor <= week_end
        ]
        weekly_completed = sum(1 for t in week_tasks if t.status == "completed")
        weekly_allocated = sum(t.estimated_minutes or 0 for t in week_tasks)

        if profile.capacity_mode == "per_goal" and active_goals:
            weekly_available = sum(g.weekly_available_hours for g in active_goals) * 60
        else:
            weekly_available = profile.default_weekly_hours * 60

        deadlines: list[DashboardDeadlineItem] = []
        for g in active_goals:
            if g.target_date is not None and user_today <= g.target_date <= horizon_end:
                deadlines.append(
                    DashboardDeadlineItem(
                        entity_type="goal",
                        entity_id=g.id,
                        goal_id=g.id,
                        title=g.title,
                        subtitle=f"Goal deadline · {g.category}",
                        due_date=g.target_date,
                        priority=g.priority,
                        status=g.status,
                    )
                )
        for t in non_archived_tasks:
            if (
                t.status in ("todo", "in_progress")
                and t.due_date is not None
                and user_today <= t.due_date <= horizon_end
            ):
                deadlines.append(
                    DashboardDeadlineItem(
                        entity_type="task",
                        entity_id=t.id,
                        goal_id=t.goal_id,
                        title=t.title,
                        subtitle=goal_titles.get(t.goal_id, ""),
                        due_date=t.due_date,
                        priority=t.priority,
                        status=t.status,
                    )
                )
        deadlines.sort(key=lambda item: item.due_date)

        def to_task_inline(t: Task):
            return hydrate_task_inline(
                t,
                goal_title=goal_titles.get(t.goal_id, ""),
                milestone_title=milestone_titles.get(t.milestone_id) if t.milestone_id else None,
                depends_on_title=task_titles.get(t.depends_on_task_id) if t.depends_on_task_id else None,
                today=user_today,
            )

        return DashboardSummaryRead(
            full_name=profile.full_name,
            timezone=profile.timezone,
            current_date=user_today,
            greeting=greeting,
            stats=DashboardStats(
                active_goals_count=len(active_goals),
                completed_goals_count=len(completed_goals),
                archived_goals_count=len(archived_goals),
                total_non_archived_tasks=overall_metrics.total_tasks,
                completed_tasks_count=overall_metrics.completed_tasks,
                today_tasks_count=len(today_task_models),
                overdue_tasks_count=len(overdue_task_models),
                weekly_completed_tasks=weekly_completed,
                weekly_total_tasks=len(week_tasks),
                weekly_available_minutes=weekly_available,
                weekly_allocated_minutes=weekly_allocated,
                overall_progress_percent=overall_metrics.progress_percent,
            ),
            active_goals=[
                hydrate_goal_read(
                    g,
                    tasks_by_goal.get(g.id, []),
                    milestones_by_goal.get(g.id, []),
                    user_today,
                )
                for g in active_goals
            ],
            completed_goals=[
                hydrate_goal_read(
                    g,
                    tasks_by_goal.get(g.id, []),
                    milestones_by_goal.get(g.id, []),
                    user_today,
                )
                for g in completed_goals
            ],
            today_tasks=[to_task_inline(t) for t in today_task_models],
            overdue_tasks=[to_task_inline(t) for t in overdue_task_models],
            upcoming_deadlines=deadlines[:12],
            recent_activity=[ActivityRecordRead.model_validate(a) for a in activities],
        )
