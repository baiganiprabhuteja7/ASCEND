from datetime import date, datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.goal import Goal
from app.models.profile import new_uuid
from app.models.task import Task
from app.repositories.goal_repository import GoalRepository
from app.repositories.milestone_repository import MilestoneRepository
from app.repositories.profile_repository import ProfileRepository
from app.repositories.task_repository import TaskRepository
from app.schemas.common import PaginatedResponse
from app.schemas.goal import SortDirection
from app.schemas.task import (
    TaskCreate,
    TaskRead,
    TaskRescheduleRequest,
    TaskSortField,
    TaskUpdate,
    TaskView,
)
from app.services.goal_service import hydrate_task_inline
from app.services.profile_service import ProfileService
from app.services.progress_utils import (
    PRIORITY_RANK,
    current_week_bounds,
    is_task_overdue,
    parse_uuid_or_404,
    reconcile_goal_status,
    resolve_user_datetime,
)


class TaskService:
    def __init__(
        self,
        task_repo: TaskRepository | None = None,
        goal_repo: GoalRepository | None = None,
        milestone_repo: MilestoneRepository | None = None,
        profile_service: ProfileService | None = None,
    ) -> None:
        self.task_repo = task_repo or TaskRepository()
        self.goal_repo = goal_repo or GoalRepository()
        self.milestone_repo = milestone_repo or MilestoneRepository()
        self.profile_service = profile_service or ProfileService(ProfileRepository())

    def _user_today(self, db: Session, current_user: AuthenticatedUser) -> date:
        profile = self.profile_service.get_or_initialize_profile(db, current_user)
        today, _ = resolve_user_datetime(profile.timezone)
        return today

    def _require_owned_goal(self, db: Session, current_user: AuthenticatedUser, goal_id: str) -> Goal:
        goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=goal_id)
        if goal is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
        return goal

    def _require_owned_task(self, db: Session, current_user: AuthenticatedUser, raw_task_id: str) -> Task:
        task_id = parse_uuid_or_404(raw_task_id, "Task not found")
        task = self.task_repo.get_by_id(db, user_id=current_user.id, task_id=task_id)
        if task is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
        return task

    def _validate_milestone_for_goal(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        milestone_id: str,
        goal_id: str,
    ) -> None:
        milestone = self.milestone_repo.get_by_id(
            db, user_id=current_user.id, milestone_id=milestone_id
        )
        if milestone is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found")
        if milestone.is_archived:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Cannot assign a task to an archived milestone.",
            )
        if milestone.goal_id != goal_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Milestone does not belong to the selected goal.",
            )

    def _validate_dependency(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        task_id: str | None,
        depends_on_task_id: str,
    ) -> None:
        if task_id is not None and depends_on_task_id == task_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="A task cannot depend on itself.",
            )

        dep_task = self.task_repo.get_by_id(
            db, user_id=current_user.id, task_id=depends_on_task_id
        )
        if dep_task is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Dependency task not found",
            )
        if dep_task.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Cannot depend on an archived task.",
            )

        if task_id is None:
            return

        # Walk ancestor chain to detect direct or indirect circular dependencies.
        dep_map = self.task_repo.list_all_user_task_dependencies(db, user_id=current_user.id)
        cursor: str | None = depends_on_task_id
        visited: set[str] = set()
        while cursor is not None:
            if cursor == task_id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Circular task dependency detected.",
                )
            if cursor in visited:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Circular task dependency detected.",
                )
            visited.add(cursor)
            cursor = dep_map.get(cursor)

    def _hydrate_task(self, db: Session, current_user: AuthenticatedUser, task: Task, today: date) -> TaskRead:
        goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=task.goal_id)
        milestone = (
            self.milestone_repo.get_by_id(db, user_id=current_user.id, milestone_id=task.milestone_id)
            if task.milestone_id
            else None
        )
        dep = (
            self.task_repo.get_by_id(db, user_id=current_user.id, task_id=task.depends_on_task_id)
            if task.depends_on_task_id
            else None
        )
        return hydrate_task_inline(
            task,
            goal_title=goal.title if goal else "",
            milestone_title=milestone.title if milestone else None,
            depends_on_title=dep.title if dep else None,
            today=today,
        )

    def _hydrate_task_list(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        tasks: list[Task],
        today: date,
    ) -> list[TaskRead]:
        goals = self.goal_repo.list_all(db, user_id=current_user.id, include_archived=True)
        goal_ids = [g.id for g in goals]
        milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=goal_ids, include_archived=True
        )
        goal_titles = {g.id: g.title for g in goals}
        milestone_titles = {m.id: m.title for m in milestones}
        task_titles = {t.id: t.title for t in tasks}
        # If a dependency was excluded by filter, map lookup falls back safely.
        return [
            hydrate_task_inline(
                t,
                goal_title=goal_titles.get(t.goal_id, ""),
                milestone_title=milestone_titles.get(t.milestone_id) if t.milestone_id else None,
                depends_on_title=task_titles.get(t.depends_on_task_id) if t.depends_on_task_id else None,
                today=today,
            )
            for t in tasks
        ]

    def _reconcile_goal(self, db: Session, current_user: AuthenticatedUser, goal: Goal) -> None:
        goal_tasks = self.task_repo.list_for_goal(db, user_id=current_user.id, goal_id=goal.id)
        next_status = reconcile_goal_status(goal, goal_tasks)
        if next_status != goal.status:
            goal.status = next_status
            if next_status == "completed":
                activity = ActivityRecord(
                    user_id=current_user.id,
                    event_type="goal_completed",
                    entity_type="goal",
                    entity_id=goal.id,
                    goal_id=goal.id,
                    summary=f"Completed all tasks for goal '{goal.title}'",
                )
                self.goal_repo.save(db, user_id=current_user.id, goal=goal, activity=activity)
            else:
                self.goal_repo.save(db, user_id=current_user.id, goal=goal)

    def list_tasks(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        view: TaskView = "all",
        goal_id: str | None = None,
        milestone_id: str | None = None,
        status_filter: str | None = None,
        priority: str | None = None,
        origin: str | None = None,
        q: str | None = None,
        sort_by: TaskSortField = "scheduled_date",
        sort_dir: SortDirection = "asc",
        limit: int = 20,
        offset: int = 0,
    ) -> PaginatedResponse[TaskRead]:
        today = self._user_today(db, current_user)
        week_start, week_end = current_week_bounds(today)

        normalized_goal_id = parse_uuid_or_404(goal_id, "Goal not found") if goal_id else None
        normalized_ms_id = (
            parse_uuid_or_404(milestone_id, "Milestone not found") if milestone_id else None
        )

        include_archived_goals = view == "archived" or status_filter == "archived"
        all_tasks = self.task_repo.list_for_user(
            db, user_id=current_user.id, include_archived_goals=include_archived_goals
        )
        hydrated_all = self._hydrate_task_list(db, current_user, all_tasks, today)

        filtered: list[TaskRead] = []
        search_lower = q.strip().lower() if q else ""
        for item in hydrated_all:
            if normalized_goal_id and item.goal_id != normalized_goal_id:
                continue
            if normalized_ms_id and item.milestone_id != normalized_ms_id:
                continue
            if priority and item.priority != priority:
                continue
            if origin and item.origin != origin:
                continue
            if status_filter:
                if item.status != status_filter:
                    continue
            else:
                # View filtering
                if view == "archived":
                    if item.status != "archived":
                        continue
                elif item.status == "archived":
                    continue

                if view == "today":
                    if item.scheduled_date != today:
                        continue
                elif view == "week":
                    target = item.scheduled_date or item.due_date
                    if target is None or not (week_start <= target <= week_end):
                        continue
                elif view == "upcoming":
                    if item.status not in ("todo", "in_progress"):
                        continue
                    anchor = item.scheduled_date or item.due_date
                    if anchor is None or anchor <= today:
                        continue
                elif view == "overdue":
                    if not item.is_overdue:
                        continue
                elif view == "completed":
                    if item.status != "completed":
                        continue

            if search_lower:
                haystack = " ".join(
                    [item.title, item.description, item.completion_criteria or "", item.goal_title]
                ).lower()
                if search_lower not in haystack:
                    continue
            filtered.append(item)

        reverse = sort_dir == "desc"
        if sort_by == "scheduled_date":
            filtered.sort(
                key=lambda x: (
                    x.scheduled_date is None,
                    -(x.scheduled_date.toordinal()) if (reverse and x.scheduled_date) else (x.scheduled_date.toordinal() if x.scheduled_date else 0),
                )
            )
        elif sort_by == "due_date":
            filtered.sort(
                key=lambda x: (
                    x.due_date is None,
                    -(x.due_date.toordinal()) if (reverse and x.due_date) else (x.due_date.toordinal() if x.due_date else 0),
                )
            )
        elif sort_by == "priority":
            filtered.sort(key=lambda x: PRIORITY_RANK.get(x.priority, 0), reverse=reverse)
        elif sort_by == "updated_at":
            filtered.sort(key=lambda x: x.updated_at, reverse=reverse)
        else:
            filtered.sort(key=lambda x: x.created_at, reverse=reverse)

        total = len(filtered)
        return PaginatedResponse[TaskRead](
            items=filtered[offset : offset + limit],
            total=total,
            limit=limit,
            offset=offset,
        )

    def create_task(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        payload: TaskCreate,
    ) -> TaskRead:
        today = self._user_today(db, current_user)
        goal = self._require_owned_goal(db, current_user, payload.goal_id)
        if goal.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Cannot add tasks to an archived goal.",
            )

        if payload.milestone_id is not None:
            self._validate_milestone_for_goal(
                db, current_user, milestone_id=payload.milestone_id, goal_id=goal.id
            )
        if payload.depends_on_task_id is not None:
            self._validate_dependency(
                db, current_user, task_id=None, depends_on_task_id=payload.depends_on_task_id
            )

        task_id = new_uuid()
        task = Task(
            id=task_id,
            goal_id=goal.id,
            user_id=current_user.id,
            milestone_id=payload.milestone_id,
            plan_revision_id=None,
            depends_on_task_id=payload.depends_on_task_id,
            title=payload.title,
            description=payload.description,
            priority=payload.priority,
            status=payload.status,
            origin="manual",
            scheduled_date=payload.scheduled_date,
            due_date=payload.due_date,
            estimated_minutes=payload.estimated_minutes,
            completion_criteria=payload.completion_criteria,
        )
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="task_created",
            entity_type="task",
            entity_id=task_id,
            goal_id=goal.id,
            summary=f"Added task '{payload.title}'",
            event_metadata={"priority": payload.priority},
        )
        created = self.task_repo.create(
            db, user_id=current_user.id, task=task, goal=goal, activity=activity
        )
        self._reconcile_goal(db, current_user, goal)
        return self._hydrate_task(db, current_user, created, today)

    def get_task(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_task_id: str,
        *,
        include_archived: bool = False,
    ) -> TaskRead:
        today = self._user_today(db, current_user)
        task = self._require_owned_task(db, current_user, raw_task_id)
        if task.status == "archived" and not include_archived:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
        return self._hydrate_task(db, current_user, task, today)

    def update_task(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_task_id: str,
        payload: TaskUpdate,
    ) -> TaskRead:
        today = self._user_today(db, current_user)
        task = self._require_owned_task(db, current_user, raw_task_id)
        if task.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Archived tasks must be restored before editing.",
            )

        changes = payload.model_dump(exclude_unset=True)
        if not changes:
            return self._hydrate_task(db, current_user, task, today)

        old_goal_id = task.goal_id
        target_goal_id = changes.get("goal_id", task.goal_id)
        target_goal = self._require_owned_goal(db, current_user, target_goal_id)
        if target_goal.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Cannot assign a task to an archived goal.",
            )

        # If moving across goals without explicitly providing a milestone, clear stale milestone link.
        if "goal_id" in changes and changes["goal_id"] != old_goal_id and "milestone_id" not in changes:
            changes["milestone_id"] = None

        target_milestone_id = changes.get("milestone_id", task.milestone_id)
        if target_milestone_id is not None:
            self._validate_milestone_for_goal(
                db, current_user, milestone_id=target_milestone_id, goal_id=target_goal.id
            )

        if "depends_on_task_id" in changes and changes["depends_on_task_id"] is not None:
            self._validate_dependency(
                db,
                current_user,
                task_id=task.id,
                depends_on_task_id=changes["depends_on_task_id"],
            )

        previous_status = task.status
        for field, value in changes.items():
            setattr(task, field, value)

        event_type = "task_updated"
        summary = f"Updated task '{task.title}'"
        if "status" in changes:
            new_status = changes["status"]
            if new_status == "completed" and previous_status != "completed":
                task.completed_at = datetime.now(timezone.utc)
                event_type = "task_completed"
                summary = f"Completed task '{task.title}'"
            elif previous_status == "completed" and new_status in ("todo", "in_progress"):
                task.completed_at = None
                event_type = "task_reopened"
                summary = f"Reopened task '{task.title}'"

        activity = ActivityRecord(
            user_id=current_user.id,
            event_type=event_type,
            entity_type="task",
            entity_id=task.id,
            goal_id=target_goal.id,
            summary=summary,
        )
        saved = self.task_repo.save(
            db, user_id=current_user.id, task=task, goal=target_goal, activity=activity
        )

        self._reconcile_goal(db, current_user, target_goal)
        if old_goal_id != target_goal.id:
            old_goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=old_goal_id)
            if old_goal is not None:
                self._reconcile_goal(db, current_user, old_goal)

        return self._hydrate_task(db, current_user, saved, today)

    def reschedule_task(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_task_id: str,
        payload: TaskRescheduleRequest,
    ) -> TaskRead:
        today = self._user_today(db, current_user)
        task = self._require_owned_task(db, current_user, raw_task_id)
        if task.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Archived tasks must be restored before rescheduling.",
            )
        goal = self._require_owned_goal(db, current_user, task.goal_id)
        if payload.mode == "next_available_slot":
            from app.services.planner_service import PlannerService

            slot = PlannerService(self.profile_service).find_next_available_slot(
                db,
                current_user,
                task=task,
                goal=goal,
                start_from=today,
            )
            task.scheduled_date = slot
            if task.due_date is not None and task.due_date < slot:
                task.due_date = slot
        else:
            fields = payload.model_fields_set
            if "scheduled_date" in fields:
                task.scheduled_date = payload.scheduled_date
            if "due_date" in fields:
                task.due_date = payload.due_date
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="task_rescheduled",
            entity_type="task",
            entity_id=task.id,
            goal_id=goal.id,
            summary=f"Rescheduled task '{task.title}'",
            event_metadata={
                "scheduled_date": task.scheduled_date.isoformat() if task.scheduled_date else None,
                "due_date": task.due_date.isoformat() if task.due_date else None,
            },
        )
        saved = self.task_repo.save(
            db, user_id=current_user.id, task=task, goal=goal, activity=activity
        )
        return self._hydrate_task(db, current_user, saved, today)

    def archive_task(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_task_id: str,
    ) -> TaskRead:
        today = self._user_today(db, current_user)
        task = self._require_owned_task(db, current_user, raw_task_id)
        goal = self._require_owned_goal(db, current_user, task.goal_id)
        if task.status != "archived":
            task.status = "archived"
            task.archived_at = datetime.now(timezone.utc)
            activity = ActivityRecord(
                user_id=current_user.id,
                event_type="task_archived",
                entity_type="task",
                entity_id=task.id,
                goal_id=goal.id,
                summary=f"Archived task '{task.title}'",
            )
            task = self.task_repo.save(
                db, user_id=current_user.id, task=task, goal=goal, activity=activity
            )
            self._reconcile_goal(db, current_user, goal)
        return self._hydrate_task(db, current_user, task, today)

    def restore_task(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_task_id: str,
    ) -> TaskRead:
        today = self._user_today(db, current_user)
        task = self._require_owned_task(db, current_user, raw_task_id)
        goal = self._require_owned_goal(db, current_user, task.goal_id)
        if goal.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Restore the parent goal before restoring its tasks.",
            )
        if task.status == "archived":
            if task.milestone_id:
                ms = self.milestone_repo.get_by_id(
                    db, user_id=current_user.id, milestone_id=task.milestone_id
                )
                if ms is None or ms.is_archived or ms.goal_id != goal.id:
                    task.milestone_id = None
            task.status = "todo"
            task.completed_at = None
            task.archived_at = None
            activity = ActivityRecord(
                user_id=current_user.id,
                event_type="task_restored",
                entity_type="task",
                entity_id=task.id,
                goal_id=goal.id,
                summary=f"Restored task '{task.title}'",
            )
            task = self.task_repo.save(
                db, user_id=current_user.id, task=task, goal=goal, activity=activity
            )
            self._reconcile_goal(db, current_user, goal)
        return self._hydrate_task(db, current_user, task, today)

    def delete_task(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_task_id: str,
    ) -> None:
        task = self._require_owned_task(db, current_user, raw_task_id)
        goal = self._require_owned_goal(db, current_user, task.goal_id)
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="task_deleted",
            entity_type="task",
            entity_id=task.id,
            goal_id=goal.id,
            summary=f"Deleted task '{task.title}'",
        )
        self.task_repo.delete(db, user_id=current_user.id, task=task, goal=goal, activity=activity)
        self._reconcile_goal(db, current_user, goal)
