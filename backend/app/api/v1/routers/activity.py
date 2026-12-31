from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.activity import ActivityRecordRead
from app.schemas.common import PaginatedResponse
from app.services.activity_service import ActivityService

router = APIRouter(prefix="/activity", tags=["activity"])
activity_service = ActivityService()


@router.get("", response_model=PaginatedResponse[ActivityRecordRead])
def list_activity_records(
    goal_id: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PaginatedResponse[ActivityRecordRead]:
    """List recent persisted activity records for the authenticated user."""
    return activity_service.list_activity(
        db,
        current_user,
        limit=limit,
        offset=offset,
        goal_id=goal_id,
    )
