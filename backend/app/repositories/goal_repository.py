from collections.abc import Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import commit_and_refresh, set_rls_context
from app.models.activity import ActivityRecord
from app.models.goal import Goal, Milestone, PlanRevision
from app.models.task import Task


class GoalRepository:
    """Encapsulates RLS-scoped Goal persistence and consolidated queries."""

    def list_all(
        self,
        db: Session,
        *,
        user_id: str,
        status: str | None = None,
        category: str | None = None,
        priority: str | None = None,
        query_text: str | None = None,
        include_archived: bool = False,
    ) -> list[Goal]:
        set_rls_context(db, user_id)
        stmt = select(Goal).where(Goal.user_id == user_id)
        if status:
            stmt = stmt.where(Goal.status == status)
        elif not include_archived:
            stmt = stmt.where(Goal.status != "archived")

        if category:
            stmt = stmt.where(func.lower(Goal.category) == category.strip().lower())
        if priority:
            stmt = stmt.where(Goal.priority == priority)
        if query_text:
            pattern = f"%{query_text.strip().lower()}%"
            stmt = stmt.where(
                func.lower(Goal.title).like(pattern) | func.lower(Goal.description).like(pattern)
            )
        return list(db.scalars(stmt.order_by(Goal.updated_at.desc(), Goal.created_at.desc())))

    def get_by_id(self, db: Session, *, user_id: str, goal_id: str) -> Goal | None:
        set_rls_context(db, user_id)
        return db.scalar(select(Goal).where(Goal.id == goal_id, Goal.user_id == user_id))

    def find_active_by_title(
        self,
        db: Session,
        *,
        user_id: str,
        title: str,
        exclude_goal_id: str | None = None,
    ) -> Goal | None:
        set_rls_context(db, user_id)
        normalized = title.strip().lower()
        stmt = select(Goal).where(
            Goal.user_id == user_id,
            Goal.status != "archived",
            func.lower(func.btrim(Goal.title)) == normalized,
        )
        if exclude_goal_id is not None:
            stmt = stmt.where(Goal.id != exclude_goal_id)
        return db.scalar(stmt)

    def create(
        self,
        db: Session,
        *,
        user_id: str,
        goal: Goal,
        activity: ActivityRecord | None = None,
    ) -> Goal:
        set_rls_context(db, user_id)
        db.add(goal)
        db.flush()
        if activity is not None:
            db.add(activity)
        commit_and_refresh(db, goal)
        return goal

    def save(
        self,
        db: Session,
        *,
        user_id: str,
        goal: Goal,
        activity: ActivityRecord | None = None,
    ) -> Goal:
        set_rls_context(db, user_id)
        if activity is not None:
            db.add(activity)
        commit_and_refresh(db, goal)
        return goal

    def delete(
        self,
        db: Session,
        *,
        user_id: str,
        goal: Goal,
        activity: ActivityRecord | None = None,
    ) -> None:
        set_rls_context(db, user_id)
        db.delete(goal)
        db.flush()
        if activity is not None:
            db.add(activity)
        db.commit()

    def load_tasks_for_goals(
        self,
        db: Session,
        *,
        user_id: str,
        goal_ids: Sequence[str],
    ) -> list[Task]:
        if not goal_ids:
            return []
        set_rls_context(db, user_id)
        return list(
            db.scalars(
                select(Task)
                .where(Task.user_id == user_id, Task.goal_id.in_(goal_ids))
                .order_by(Task.created_at.asc())
            )
        )

    def load_milestones_for_goals(
        self,
        db: Session,
        *,
        user_id: str,
        goal_ids: Sequence[str],
        include_archived: bool = False,
    ) -> list[Milestone]:
        if not goal_ids:
            return []
        set_rls_context(db, user_id)
        stmt = select(Milestone).where(
            Milestone.user_id == user_id, Milestone.goal_id.in_(goal_ids)
        )
        if not include_archived:
            stmt = stmt.where(Milestone.is_archived.is_(False))
        return list(db.scalars(stmt.order_by(Milestone.sequence.asc(), Milestone.created_at.asc())))

    def get_active_plan_revision(
        self,
        db: Session,
        *,
        user_id: str,
        goal_id: str,
    ) -> PlanRevision | None:
        set_rls_context(db, user_id)
        return db.scalar(
            select(PlanRevision).where(
                PlanRevision.user_id == user_id,
                PlanRevision.goal_id == goal_id,
                PlanRevision.is_active.is_(True),
            )
        )
