from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.goal import (
    MilestoneCreate,
    MilestoneRead,
    MilestoneReorderRequest,
    MilestoneUpdate,
)
from app.services.milestone_service import MilestoneService

router = APIRouter(tags=["milestones"])
milestone_service = MilestoneService()


@router.post(
    "/goals/{goal_id}/milestones",
    response_model=MilestoneRead,
    status_code=status.HTTP_201_CREATED,
)
def create_milestone(
    goal_id: str,
    payload: MilestoneCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> MilestoneRead:
    return milestone_service.create_milestone(db, current_user, goal_id, payload)


@router.post("/goals/{goal_id}/milestones/reorder", response_model=list[MilestoneRead])
def reorder_milestones(
    goal_id: str,
    payload: MilestoneReorderRequest,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[MilestoneRead]:
    return milestone_service.reorder_milestones(db, current_user, goal_id, payload)


@router.patch("/milestones/{milestone_id}", response_model=MilestoneRead)
def update_milestone(
    milestone_id: str,
    payload: MilestoneUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> MilestoneRead:
    return milestone_service.update_milestone(db, current_user, milestone_id, payload)


@router.post("/milestones/{milestone_id}/archive", response_model=MilestoneRead)
def archive_milestone(
    milestone_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> MilestoneRead:
    return milestone_service.archive_milestone(db, current_user, milestone_id)


@router.delete("/milestones/{milestone_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_milestone(
    milestone_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    milestone_service.delete_milestone(db, current_user, milestone_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
