from collections import defaultdict
from datetime import date, datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.goal import Goal, Milestone
from app.models.task import Task
from app.models.profile import new_uuid
from app.repositories.activity_repository import ActivityRepository
from app.repositories.goal_repository import GoalRepository
from app.repositories.profile_repository import ProfileRepository
from app.schemas.activity import ActivityRecordRead
from app.schemas.common import PaginatedResponse
from app.schemas.goal import (
    GoalCreate,
    GoalRead,
    GoalSortField,
    GoalUpdate,
    GoalWorkspaceRead,
    MilestoneRead,
    PlanRevisionSummary,
    SortDirection,
    TaskInlineRead,
)
from app.services.profile_service import ProfileService
from app.services.progress_utils import (
    PRIORITY_RANK,
    compute_progress_metrics,
    is_task_overdue,
    parse_uuid_or_404,
    reconcile_goal_status,
    resolve_user_datetime,
)


def hydrate_goal_read(
    goal: Goal,
    tasks: list[Task],
    milestones: list[Milestone],
    today: date,
) -> GoalRead:
    metrics = compute_progress_metrics(tasks, today)
    base = GoalRead.model_validate(goal)
    return base.model_copy(
        update={
            "total_tasks": metrics.total_tasks,
            "completed_tasks": metrics.completed_tasks,
            "in_progress_tasks": metrics.in_progress_tasks,
            "overdue_tasks": metrics.overdue_tasks,
            "progress_percent": metrics.progress_percent,
            "estimated_minutes_total": metrics.estimated_minutes_total,
            "completed_estimated_minutes": metrics.completed_estimated_minutes,
            "actual_minutes_total": metrics.actual_minutes_total,
            "milestone_count": len(milestones),
        }
    )


def hydrate_task_inline(
    task: Task,
    *,
    goal_title: str,
    milestone_title: str | None,
    depends_on_title: str | None,
    today: date,
) -> TaskInlineRead:
    base = TaskInlineRead.model_validate(task)
    return base.model_copy(
        update={
            "goal_title": goal_title,
            "milestone_title": milestone_title,
            "depends_on_title": depends_on_title,
            "is_overdue": is_task_overdue(task, today),
        }
    )


class GoalService:
    def __init__(
        self,
        goal_repo: GoalRepository | None = None,
        activity_repo: ActivityRepository | None = None,
        profile_service: ProfileService | None = None,
    ) -> None:
        self.goal_repo = goal_repo or GoalRepository()
        self.activity_repo = activity_repo or ActivityRepository()
        self.profile_service = profile_service or ProfileService(ProfileRepository())

    def _user_today(self, db: Session, current_user: AuthenticatedUser) -> date:
        profile = self.profile_service.get_or_initialize_profile(db, current_user)
        today, _ = resolve_user_datetime(profile.timezone)
        return today

    def _require_owned_goal(self, db: Session, current_user: AuthenticatedUser, raw_goal_id: str) -> Goal:
        goal_id = parse_uuid_or_404(raw_goal_id, "Goal not found")
        goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=goal_id)
        if goal is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
        return goal

    def _hydrate_goal_list(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        goals: list[Goal],
        today: date,
    ) -> list[GoalRead]:
        goal_ids = [goal.id for goal in goals]
        tasks = self.goal_repo.load_tasks_for_goals(db, user_id=current_user.id, goal_ids=goal_ids)
        milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=goal_ids
        )
        tasks_by_goal: dict[str, list[Task]] = defaultdict(list)
        for task in tasks:
            tasks_by_goal[task.goal_id].append(task)
        milestones_by_goal: dict[str, list[Milestone]] = defaultdict(list)
        for milestone in milestones:
            milestones_by_goal[milestone.goal_id].append(milestone)
        return [
            hydrate_goal_read(
                goal,
                tasks_by_goal.get(goal.id, []),
                milestones_by_goal.get(goal.id, []),
                today,
            )
            for goal in goals
        ]

    def list_goals(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        q: str | None = None,
        status_filter: str | None = None,
        category: str | None = None,
        priority: str | None = None,
        include_archived: bool = False,
        sort_by: GoalSortField = "updated_at",
        sort_dir: SortDirection = "desc",
        limit: int = 20,
        offset: int = 0,
    ) -> PaginatedResponse[GoalRead]:
        today = self._user_today(db, current_user)
        goals = self.goal_repo.list_all(
            db,
            user_id=current_user.id,
            status=status_filter,
            category=category,
            priority=priority,
            query_text=q,
            include_archived=include_archived,
        )
        hydrated = self._hydrate_goal_list(db, current_user, goals, today)

        reverse = sort_dir == "desc"
        if sort_by == "target_date":
            # Keep goals without deadlines cleanly at the end regardless of direction.
            hydrated.sort(
                key=lambda item: (
                    item.target_date is None,
                    -(item.target_date.toordinal()) if (reverse and item.target_date) else (item.target_date.toordinal() if item.target_date else 0),
                )
            )
        elif sort_by == "progress":
            hydrated.sort(key=lambda item: item.progress_percent, reverse=reverse)
        elif sort_by == "priority":
            hydrated.sort(key=lambda item: PRIORITY_RANK.get(item.priority, 0), reverse=reverse)
        elif sort_by == "created_at":
            hydrated.sort(key=lambda item: item.created_at, reverse=reverse)
        else:
            hydrated.sort(key=lambda item: item.updated_at, reverse=reverse)

        total = len(hydrated)
        paged = hydrated[offset : offset + limit]
        return PaginatedResponse[GoalRead](items=paged, total=total, limit=limit, offset=offset)

    def create_goal(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        payload: GoalCreate,
    ) -> GoalRead:
        today = self._user_today(db, current_user)
        duplicate = self.goal_repo.find_active_by_title(
            db, user_id=current_user.id, title=payload.title
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An active goal with this title already exists.",
            )

        goal_id = new_uuid()
        goal = Goal(
            id=goal_id,
            user_id=current_user.id,
            title=payload.title,
            description=payload.description,
            category=payload.category,
            priority=payload.priority,
            status="not_started",
            skill_level=payload.skill_level,
            target_date=payload.target_date,
            weekly_available_hours=payload.weekly_available_hours,
            learning_preferences=payload.learning_preferences,
            learning_constraints=payload.learning_constraints,
        )
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="goal_created",
            entity_type="goal",
            entity_id=goal_id,
            goal_id=goal_id,
            summary=f"Created goal: {payload.title}",
            event_metadata={"category": payload.category, "priority": payload.priority},
        )
        try:
            created = self.goal_repo.create(db, user_id=current_user.id, goal=goal, activity=activity)
        except IntegrityError as error:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An active goal with this title already exists.",
            ) from error
        return hydrate_goal_read(created, [], [], today)

    def get_goal(self, db: Session, current_user: AuthenticatedUser, raw_goal_id: str) -> GoalRead:
        today = self._user_today(db, current_user)
        goal = self._require_owned_goal(db, current_user, raw_goal_id)
        tasks = self.goal_repo.load_tasks_for_goals(db, user_id=current_user.id, goal_ids=[goal.id])
        milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=[goal.id]
        )
        return hydrate_goal_read(goal, tasks, milestones, today)

    def get_workspace(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
    ) -> GoalWorkspaceRead:
        today = self._user_today(db, current_user)
        goal = self._require_owned_goal(db, current_user, raw_goal_id)
        tasks = self.goal_repo.load_tasks_for_goals(db, user_id=current_user.id, goal_ids=[goal.id])
        milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=[goal.id]
        )
        revision = self.goal_repo.get_active_plan_revision(
            db, user_id=current_user.id, goal_id=goal.id
        )
        activities, _ = self.activity_repo.list_recent(
            db, user_id=current_user.id, limit=15, offset=0, goal_id=goal.id
        )

        milestone_titles = {m.id: m.title for m in milestones}
        task_titles = {t.id: t.title for t in tasks}
        tasks_by_milestone: dict[str, list[Task]] = defaultdict(list)
        for task in tasks:
            if task.milestone_id:
                tasks_by_milestone[task.milestone_id].append(task)

        hydrated_milestones = []
        for milestone in milestones:
            m_tasks = tasks_by_milestone.get(milestone.id, [])
            m_metrics = compute_progress_metrics(m_tasks, today)
            m_read = MilestoneRead.model_validate(milestone).model_copy(
                update={
                    "total_tasks": m_metrics.total_tasks,
                    "completed_tasks": m_metrics.completed_tasks,
                    "progress_percent": m_metrics.progress_percent,
                    "estimated_minutes_total": m_metrics.estimated_minutes_total,
                }
            )
            hydrated_milestones.append(m_read)

        hydrated_tasks = [
            hydrate_task_inline(
                task,
                goal_title=goal.title,
                milestone_title=milestone_titles.get(task.milestone_id) if task.milestone_id else None,
                depends_on_title=task_titles.get(task.depends_on_task_id) if task.depends_on_task_id else None,
                today=today,
            )
            for task in tasks
        ]

        return GoalWorkspaceRead(
            goal=hydrate_goal_read(goal, tasks, milestones, today),
            milestones=hydrated_milestones,
            tasks=hydrated_tasks,
            recent_activity=[ActivityRecordRead.model_validate(item) for item in activities],
            active_plan_revision=(
                PlanRevisionSummary.model_validate(revision) if revision is not None else None
            ),
        )

    def update_goal(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
        payload: GoalUpdate,
    ) -> GoalRead:
        today = self._user_today(db, current_user)
        goal = self._require_owned_goal(db, current_user, raw_goal_id)
        if goal.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Archived goals must be restored before editing.",
            )

        changes = payload.model_dump(exclude_unset=True)
        if "title" in changes:
            duplicate = self.goal_repo.find_active_by_title(
                db,
                user_id=current_user.id,
                title=changes["title"],
                exclude_goal_id=goal.id,
            )
            if duplicate is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="An active goal with this title already exists.",
                )

        if not changes:
            return self.get_goal(db, current_user, goal.id)

        for field, value in changes.items():
            setattr(goal, field, value)

        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="goal_updated",
            entity_type="goal",
            entity_id=goal.id,
            goal_id=goal.id,
            summary=f"Updated goal: {goal.title}",
            event_metadata={"updated_fields": sorted(changes.keys())},
        )
        try:
            saved = self.goal_repo.save(db, user_id=current_user.id, goal=goal, activity=activity)
        except IntegrityError as error:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An active goal with this title already exists.",
            ) from error

        tasks = self.goal_repo.load_tasks_for_goals(db, user_id=current_user.id, goal_ids=[saved.id])
        milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=[saved.id]
        )
        return hydrate_goal_read(saved, tasks, milestones, today)

    def archive_goal(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
    ) -> GoalRead:
        today = self._user_today(db, current_user)
        goal = self._require_owned_goal(db, current_user, raw_goal_id)
        if goal.status == "archived":
            return self.get_goal(db, current_user, goal.id)

        goal.status = "archived"
        goal.archived_at = datetime.now(timezone.utc)
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="goal_archived",
            entity_type="goal",
            entity_id=goal.id,
            goal_id=goal.id,
            summary=f"Archived goal: {goal.title}",
        )
        saved = self.goal_repo.save(db, user_id=current_user.id, goal=goal, activity=activity)
        tasks = self.goal_repo.load_tasks_for_goals(db, user_id=current_user.id, goal_ids=[saved.id])
        milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=[saved.id]
        )
        return hydrate_goal_read(saved, tasks, milestones, today)

    def restore_goal(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
    ) -> GoalRead:
        today = self._user_today(db, current_user)
        goal = self._require_owned_goal(db, current_user, raw_goal_id)
        if goal.status != "archived":
            return self.get_goal(db, current_user, goal.id)

        duplicate = self.goal_repo.find_active_by_title(
            db, user_id=current_user.id, title=goal.title, exclude_goal_id=goal.id
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot restore because an active goal already uses this title.",
            )

        tasks = self.goal_repo.load_tasks_for_goals(db, user_id=current_user.id, goal_ids=[goal.id])
        milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=[goal.id]
        )
        goal.status = "not_started"
        goal.archived_at = None
        goal.status = reconcile_goal_status(goal, tasks)
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="goal_restored",
            entity_type="goal",
            entity_id=goal.id,
            goal_id=goal.id,
            summary=f"Restored goal: {goal.title}",
        )
        saved = self.goal_repo.save(db, user_id=current_user.id, goal=goal, activity=activity)
        return hydrate_goal_read(saved, tasks, milestones, today)

    def delete_goal(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
    ) -> None:
        goal = self._require_owned_goal(db, current_user, raw_goal_id)
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="goal_deleted",
            entity_type="goal",
            entity_id=goal.id,
            goal_id=None,
            summary=f"Deleted goal: {goal.title}",
        )
        self.goal_repo.delete(db, user_id=current_user.id, goal=goal, activity=activity)
