from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.portfolio import (
    ContributionCreate,
    ContributionRead,
    ContributionUpdate,
    GoalSkillAttachRequest,
    PortfolioSummaryRead,
    SkillCreate,
    SkillRead,
    SkillUpdate,
)
from app.services.portfolio_service import PortfolioService

router = APIRouter(tags=["portfolio"])
portfolio_service = PortfolioService()


@router.get("/skills", response_model=list[SkillRead])
def list_skills(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[SkillRead]:
    return portfolio_service.list_skills(db, current_user)


@router.post("/skills", response_model=SkillRead, status_code=status.HTTP_201_CREATED)
def create_skill(
    payload: SkillCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> SkillRead:
    return portfolio_service.create_skill(db, current_user, payload)


@router.patch("/skills/{skill_id}", response_model=SkillRead)
def update_skill(
    skill_id: str,
    payload: SkillUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> SkillRead:
    return portfolio_service.update_skill(db, current_user, skill_id, payload)


@router.delete("/skills/{skill_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_skill(
    skill_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    portfolio_service.delete_skill(db, current_user, skill_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/goals/{goal_id}/skills", response_model=list[SkillRead])
def list_goal_skills(
    goal_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[SkillRead]:
    return portfolio_service.list_goal_skills(db, current_user, goal_id)


@router.post("/goals/{goal_id}/skills", status_code=status.HTTP_204_NO_CONTENT)
def attach_goal_skill(
    goal_id: str,
    payload: GoalSkillAttachRequest,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    portfolio_service.attach_skill_to_goal(db, current_user, goal_id, payload.skill_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/goals/{goal_id}/skills/{skill_id}", status_code=status.HTTP_204_NO_CONTENT)
def detach_goal_skill(
    goal_id: str,
    skill_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    portfolio_service.detach_skill_from_goal(db, current_user, goal_id, skill_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/contributions", response_model=list[ContributionRead])
def list_contributions(
    goal_id: str | None = Query(default=None),
    category: str | None = Query(default=None, max_length=40),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[ContributionRead]:
    return portfolio_service.list_contributions(db, current_user, goal_id=goal_id, category=category)


@router.post("/contributions", response_model=ContributionRead, status_code=status.HTTP_201_CREATED)
def create_contribution(
    payload: ContributionCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ContributionRead:
    return portfolio_service.create_contribution(db, current_user, payload)


@router.patch("/contributions/{contribution_id}", response_model=ContributionRead)
def update_contribution(
    contribution_id: str,
    payload: ContributionUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ContributionRead:
    return portfolio_service.update_contribution(db, current_user, contribution_id, payload)


@router.delete("/contributions/{contribution_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contribution(
    contribution_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    portfolio_service.delete_contribution(db, current_user, contribution_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/portfolio/summary", response_model=PortfolioSummaryRead)
def get_portfolio_summary(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PortfolioSummaryRead:
    return portfolio_service.get_portfolio_summary(db, current_user)
