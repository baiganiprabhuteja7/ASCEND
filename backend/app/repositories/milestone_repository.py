from datetime import datetime
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.database import commit_and_refresh, set_rls_context
from app.models.activity import ActivityRecord
from app.models.goal import Milestone
from app.models.task import Task


class MilestoneRepository:
    """Encapsulates RLS-scoped milestone creation, ordering, and safe archival."""

    def get_by_id(self, db: Session, *, user_id: str, milestone_id: str) -> Milestone | None:
        set_rls_context(db, user_id)
        return db.scalar(
            select(Milestone).where(Milestone.id == milestone_id, Milestone.user_id == user_id)
        )

    def list_active_for_goal(
        self,
        db: Session,
        *,
        user_id: str,
        goal_id: str,
    ) -> list[Milestone]:
        set_rls_context(db, user_id)
        return list(
            db.scalars(
                select(Milestone)
                .where(
                    Milestone.user_id == user_id,
                    Milestone.goal_id == goal_id,
                    Milestone.is_archived.is_(False),
                )
                .order_by(Milestone.sequence.asc(), Milestone.created_at.asc())
            )
        )

    def get_max_sequence(self, db: Session, *, user_id: str, goal_id: str) -> int:
        set_rls_context(db, user_id)
        return (
            db.scalar(
                select(func.coalesce(func.max(Milestone.sequence), 0)).where(
                    Milestone.user_id == user_id,
                    Milestone.goal_id == goal_id,
                    Milestone.is_archived.is_(False),
                )
            )
            or 0
        )

    def create(
        self,
        db: Session,
        *,
        user_id: str,
        milestone: Milestone,
        activity: ActivityRecord | None = None,
    ) -> Milestone:
        set_rls_context(db, user_id)
        db.add(milestone)
        db.flush()
        if activity is not None:
            db.add(activity)
        commit_and_refresh(db, milestone)
        return milestone

    def save(
        self,
        db: Session,
        *,
        user_id: str,
        milestone: Milestone,
        activity: ActivityRecord | None = None,
    ) -> Milestone:
        set_rls_context(db, user_id)
        if activity is not None:
            db.add(activity)
        commit_and_refresh(db, milestone)
        return milestone

    def save_reordered(
        self,
        db: Session,
        *,
        user_id: str,
        milestones: list[Milestone],
        activity: ActivityRecord | None = None,
    ) -> list[Milestone]:
        set_rls_context(db, user_id)
        for index, milestone in enumerate(milestones, start=1):
            milestone.sequence = index
        if activity is not None:
            db.add(activity)
        commit_and_refresh(db, *milestones)
        return milestones

    def archive_and_unlink_tasks(
        self,
        db: Session,
        *,
        user_id: str,
        milestone: Milestone,
        archived_at: datetime,
        remaining_active: list[Milestone],
        activity: ActivityRecord | None = None,
    ) -> Milestone:
        set_rls_context(db, user_id)
        db.execute(
            update(Task)
            .where(Task.user_id == user_id, Task.milestone_id == milestone.id)
            .values(milestone_id=None)
        )
        milestone.is_archived = True
        milestone.archived_at = archived_at
        for idx, item in enumerate(remaining_active, start=1):
            item.sequence = idx
        if activity is not None:
            db.add(activity)
        commit_and_refresh(db, milestone, *remaining_active)
        return milestone

    def delete_and_resequence(
        self,
        db: Session,
        *,
        user_id: str,
        milestone: Milestone,
        remaining_active: list[Milestone],
        activity: ActivityRecord | None = None,
    ) -> None:
        set_rls_context(db, user_id)
        db.delete(milestone)
        for idx, item in enumerate(remaining_active, start=1):
            item.sequence = idx
        if activity is not None:
            db.add(activity)
        db.flush()
        for item in remaining_active:
            db.refresh(item)
        db.commit()
