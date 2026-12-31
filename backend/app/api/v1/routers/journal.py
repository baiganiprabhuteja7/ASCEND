from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.common import PaginatedResponse
from app.schemas.journal import JournalEntryCreate, JournalEntryRead, JournalEntryType, JournalEntryUpdate
from app.services.journal_service import JournalService

router = APIRouter(prefix="/journal", tags=["journal"])
journal_service = JournalService()


@router.get("", response_model=PaginatedResponse[JournalEntryRead])
def list_journal_entries(
    entry_type: JournalEntryType | None = Query(default=None),
    goal_id: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PaginatedResponse[JournalEntryRead]:
    return journal_service.list_entries(
        db, current_user, entry_type=entry_type, goal_id=goal_id, q=q, limit=limit, offset=offset
    )


@router.post("", response_model=JournalEntryRead, status_code=status.HTTP_201_CREATED)
def create_journal_entry(
    payload: JournalEntryCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> JournalEntryRead:
    return journal_service.create_entry(db, current_user, payload)


@router.patch("/{entry_id}", response_model=JournalEntryRead)
def update_journal_entry(
    entry_id: str,
    payload: JournalEntryUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> JournalEntryRead:
    return journal_service.update_entry(db, current_user, entry_id, payload)


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_journal_entry(
    entry_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    journal_service.delete_entry(db, current_user, entry_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
