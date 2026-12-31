from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import set_rls_context
from app.models.activity import ActivityRecord


class ActivityRepository:
    """Encapsulates RLS-scoped activity feed persistence and queries."""

    def add(
        self,
        db: Session,
        *,
        user_id: str,
        event_type: str,
        entity_type: str,
        summary: str,
        entity_id: str | None = None,
        goal_id: str | None = None,
        event_metadata: dict[str, object] | None = None,
    ) -> ActivityRecord:
        record = ActivityRecord(
            user_id=user_id,
            event_type=event_type,
            entity_type=entity_type,
            entity_id=entity_id,
            goal_id=goal_id,
            summary=summary[:240],
            event_metadata=event_metadata or {},
        )
        db.add(record)
        return record

    def list_recent(
        self,
        db: Session,
        *,
        user_id: str,
        limit: int = 20,
        offset: int = 0,
        goal_id: str | None = None,
    ) -> tuple[list[ActivityRecord], int]:
        set_rls_context(db, user_id)
        filters = [ActivityRecord.user_id == user_id]
        if goal_id is not None:
            filters.append(ActivityRecord.goal_id == goal_id)

        total = db.scalar(select(func.count(ActivityRecord.id)).where(*filters)) or 0
        rows = list(
            db.scalars(
                select(ActivityRecord)
                .where(*filters)
                .order_by(ActivityRecord.occurred_at.desc())
                .offset(offset)
                .limit(limit)
            )
        )
        return rows, total
