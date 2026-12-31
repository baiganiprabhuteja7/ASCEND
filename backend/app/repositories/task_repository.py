from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import commit_and_refresh, set_rls_context
from app.models.activity import ActivityRecord
from app.models.goal import Goal
from app.models.task import Task


class TaskRepository:
    """Encapsulates RLS-scoped Task CRUD, filtering, and dependency lookups."""

    def get_by_id(self, db: Session, *, user_id: str, task_id: str) -> Task | None:
        set_rls_context(db, user_id)
        return db.scalar(select(Task).where(Task.id == task_id, Task.user_id == user_id))

    def list_for_user(
        self,
        db: Session,
        *,
        user_id: str,
        include_archived_goals: bool = False,
    ) -> list[Task]:
        set_rls_context(db, user_id)
        stmt = select(Task).join(Goal, Goal.id == Task.goal_id).where(Task.user_id == user_id)
        if not include_archived_goals:
            stmt = stmt.where(Goal.status != "archived")
        return list(db.scalars(stmt.order_by(Task.created_at.desc())))

    def list_for_goal(self, db: Session, *, user_id: str, goal_id: str) -> list[Task]:
        set_rls_context(db, user_id)
        return list(
            db.scalars(
                select(Task)
                .where(Task.user_id == user_id, Task.goal_id == goal_id)
                .order_by(Task.created_at.asc())
            )
        )

    def list_all_user_task_dependencies(
        self,
        db: Session,
        *,
        user_id: str,
    ) -> dict[str, str | None]:
        set_rls_context(db, user_id)
        rows = db.execute(
            select(Task.id, Task.depends_on_task_id).where(Task.user_id == user_id)
        ).all()
        return {row[0]: row[1] for row in rows}

    def create(
        self,
        db: Session,
        *,
        user_id: str,
        task: Task,
        goal: Goal | None = None,
        activity: ActivityRecord | None = None,
    ) -> Task:
        set_rls_context(db, user_id)
        db.add(task)
        db.flush()
        if activity is not None:
            db.add(activity)
        targets = [task, goal] if goal is not None else [task]
        commit_and_refresh(db, *targets)
        return task

    def save(
        self,
        db: Session,
        *,
        user_id: str,
        task: Task,
        goal: Goal | None = None,
        activity: ActivityRecord | None = None,
    ) -> Task:
        set_rls_context(db, user_id)
        if activity is not None:
            db.add(activity)
        targets = [task, goal] if goal is not None else [task]
        commit_and_refresh(db, *targets)
        return task

    def delete(
        self,
        db: Session,
        *,
        user_id: str,
        task: Task,
        goal: Goal | None = None,
        activity: ActivityRecord | None = None,
    ) -> None:
        set_rls_context(db, user_id)
        if activity is not None:
            db.add(activity)
        db.delete(task)
        db.flush()
        if goal is not None:
            db.refresh(goal)
        db.commit()
