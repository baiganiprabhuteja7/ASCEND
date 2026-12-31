from __future__ import annotations

from datetime import date

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import commit_and_refresh, set_rls_context
from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.journal import JournalEntry
from app.models.profile import new_uuid
from app.repositories.goal_repository import GoalRepository
from app.schemas.common import PaginatedResponse
from app.schemas.journal import JournalEntryCreate, JournalEntryRead, JournalEntryType, JournalEntryUpdate
from app.services.progress_utils import parse_uuid_or_404


class JournalService:
    """Private user-owned Growth Journal CRUD and search service."""

    def __init__(self, goal_repo: GoalRepository | None = None) -> None:
        self.goal_repo = goal_repo or GoalRepository()

    def _hydrate(
        self,
        db: Session,
        user_id: str,
        rows: list[JournalEntry],
    ) -> list[JournalEntryRead]:
        goals = self.goal_repo.list_all(db, user_id=user_id, include_archived=True)
        goal_map = {g.id: g.title for g in goals}
        return [
            JournalEntryRead.model_validate(r).model_copy(
                update={"goal_title": goal_map.get(r.goal_id) if r.goal_id else None}
            )
            for r in rows
        ]

    def list_entries(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        entry_type: JournalEntryType | None = None,
        goal_id: str | None = None,
        q: str | None = None,
        limit: int = 20,
        offset: int = 0,
    ) -> PaginatedResponse[JournalEntryRead]:
        set_rls_context(db, current_user.id)
        stmt = select(JournalEntry).where(JournalEntry.user_id == current_user.id)
        if entry_type:
            stmt = stmt.where(JournalEntry.entry_type == entry_type)
        if goal_id:
            gid = parse_uuid_or_404(goal_id, "Goal not found")
            stmt = stmt.where(JournalEntry.goal_id == gid)
        if q:
            pattern = f"%{q.strip().lower()}%"
            stmt = stmt.where(
                func.lower(JournalEntry.title).like(pattern)
                | func.lower(JournalEntry.content).like(pattern)
                | func.lower(JournalEntry.lessons_learned).like(pattern)
            )
        all_rows = list(
            db.scalars(stmt.order_by(JournalEntry.entry_date.desc(), JournalEntry.created_at.desc()))
        )
        total = len(all_rows)
        paged = all_rows[offset : offset + limit]
        return PaginatedResponse[JournalEntryRead](
            items=self._hydrate(db, current_user.id, paged),
            total=total,
            limit=limit,
            offset=offset,
        )

    def create_entry(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        payload: JournalEntryCreate,
    ) -> JournalEntryRead:
        goal_id = None
        if payload.goal_id:
            gid = parse_uuid_or_404(payload.goal_id, "Goal not found")
            goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=gid)
            if goal is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
            goal_id = goal.id

        set_rls_context(db, current_user.id)
        entry = JournalEntry(
            id=new_uuid(),
            user_id=current_user.id,
            goal_id=goal_id,
            entry_type=payload.entry_type,
            title=payload.title,
            content=payload.content,
            challenges_faced=payload.challenges_faced,
            lessons_learned=payload.lessons_learned,
            wins=payload.wins,
            entry_date=payload.entry_date or date.today(),
        )
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="journal_created",
            entity_type="journal_entry",
            entity_id=entry.id,
            goal_id=goal_id,
            summary=f"Wrote {entry.entry_type} journal reflection '{entry.title}'",
        )
        db.add(entry)
        db.flush()
        db.add(activity)
        commit_and_refresh(db, entry)
        return self._hydrate(db, current_user.id, [entry])[0]

    def update_entry(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_entry_id: str,
        payload: JournalEntryUpdate,
    ) -> JournalEntryRead:
        eid = parse_uuid_or_404(raw_entry_id, "Journal entry not found")
        set_rls_context(db, current_user.id)
        entry = db.scalar(
            select(JournalEntry).where(
                JournalEntry.id == eid, JournalEntry.user_id == current_user.id
            )
        )
        if entry is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Journal entry not found"
            )

        fields = payload.model_fields_set
        if "goal_id" in fields:
            if payload.goal_id is None:
                entry.goal_id = None
            else:
                gid = parse_uuid_or_404(payload.goal_id, "Goal not found")
                goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=gid)
                if goal is None:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
                entry.goal_id = goal.id
        for attr in (
            "entry_type",
            "title",
            "content",
            "challenges_faced",
            "lessons_learned",
            "wins",
            "entry_date",
        ):
            if attr in fields and getattr(payload, attr) is not None:
                setattr(entry, attr, getattr(payload, attr))

        commit_and_refresh(db, entry)
        return self._hydrate(db, current_user.id, [entry])[0]

    def delete_entry(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_entry_id: str,
    ) -> None:
        eid = parse_uuid_or_404(raw_entry_id, "Journal entry not found")
        set_rls_context(db, current_user.id)
        entry = db.scalar(
            select(JournalEntry).where(
                JournalEntry.id == eid, JournalEntry.user_id == current_user.id
            )
        )
        if entry is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Journal entry not found"
            )
        db.delete(entry)
        db.commit()
