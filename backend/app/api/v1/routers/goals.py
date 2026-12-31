from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.common import PaginatedResponse
from app.schemas.goal import (
    GoalCreate,
    GoalPriority,
    GoalRead,
    GoalSortField,
    GoalStatus,
    GoalUpdate,
    GoalWorkspaceRead,
    SortDirection,
)
from app.schemas.planner import GoalPlanRead, PlanGenerateRequest, PlanGenerateResponse, PlanRevisionRead
from app.services.goal_service import GoalService
from app.services.planning_service import PlanningService

router = APIRouter(prefix="/goals", tags=["goals"])
goal_service = GoalService()
planning_service = PlanningService()


@router.get("", response_model=PaginatedResponse[GoalRead])
def list_goals(
    q: str | None = Query(default=None, max_length=120),
    status_filter: GoalStatus | None = Query(default=None, alias="status"),
    category: str | None = Query(default=None, max_length=40),
    priority: GoalPriority | None = Query(default=None),
    include_archived: bool = Query(default=False),
    sort_by: GoalSortField = Query(default="updated_at"),
    sort_dir: SortDirection = Query(default="desc"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PaginatedResponse[GoalRead]:
    """List user goals with search, filtering, sorting, pagination, and progress counts."""
    return goal_service.list_goals(
        db,
        current_user,
        q=q,
        status_filter=status_filter,
        category=category,
        priority=priority,
        include_archived=include_archived,
        sort_by=sort_by,
        sort_dir=sort_dir,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=GoalRead, status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: GoalCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GoalRead:
    """Create a new goal, enforcing unique non-archived title per user."""
    return goal_service.create_goal(db, current_user, payload)


@router.get("/{goal_id}", response_model=GoalRead)
def get_goal(
    goal_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GoalRead:
    return goal_service.get_goal(db, current_user, goal_id)


@router.get("/{goal_id}/workspace", response_model=GoalWorkspaceRead)
def get_goal_workspace(
    goal_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GoalWorkspaceRead:
    """Return consolidated Goal Detail Workspace payload (goal, milestones, tasks, activity)."""
    return goal_service.get_workspace(db, current_user, goal_id)


@router.patch("/{goal_id}", response_model=GoalRead)
def update_goal(
    goal_id: str,
    payload: GoalUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GoalRead:
    return goal_service.update_goal(db, current_user, goal_id, payload)


@router.post("/{goal_id}/archive", response_model=GoalRead)
def archive_goal(
    goal_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GoalRead:
    return goal_service.archive_goal(db, current_user, goal_id)


@router.post("/{goal_id}/restore", response_model=GoalRead)
def restore_goal(
    goal_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GoalRead:
    return goal_service.restore_goal(db, current_user, goal_id)


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(
    goal_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    goal_service.delete_goal(db, current_user, goal_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{goal_id}/plan", response_model=GoalPlanRead)
def get_goal_plan(
    goal_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GoalPlanRead:
    """Return active plan revision, milestones, tasks, and next recommended action."""
    return planning_service.get_goal_plan(db, current_user, goal_id)


@router.get("/{goal_id}/plan/revisions", response_model=list[PlanRevisionRead])
def list_goal_plan_revisions(
    goal_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[PlanRevisionRead]:
    """List historical plan revisions for a goal."""
    return planning_service.list_revisions(db, current_user, goal_id)


@router.post("/{goal_id}/plan/generate", response_model=PlanGenerateResponse)
def generate_goal_plan(
    goal_id: str,
    payload: PlanGenerateRequest,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PlanGenerateResponse:
    """Run deterministic rule-based plan preview or non-destructive generation/regeneration."""
    return planning_service.generate_or_preview_plan(db, current_user, goal_id, payload)
