from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.planner import PlannerResponse, PlannerScale
from app.services.planner_service import PlannerService

router = APIRouter(prefix="/planner", tags=["planner"])
planner_service = PlannerService()


@router.get("", response_model=PlannerResponse)
def get_planner(
    scale: PlannerScale = Query(default="week"),
    anchor_date: date | None = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PlannerResponse:
    """Return calendar tasks, overdue/unscheduled queues, and capacity distribution."""
    return planner_service.get_planner(db, current_user, scale=scale, anchor=anchor_date)
