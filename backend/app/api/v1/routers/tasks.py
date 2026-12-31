from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.common import PaginatedResponse
from app.schemas.goal import SortDirection
from app.schemas.task import (
    TaskCreate,
    TaskPriority,
    TaskRead,
    TaskRescheduleRequest,
    TaskSortField,
    TaskStatus,
    TaskUpdate,
    TaskView,
)
from app.services.task_service import TaskService

router = APIRouter(prefix="/tasks", tags=["tasks"])
task_service = TaskService()


@router.get("", response_model=PaginatedResponse[TaskRead])
def list_tasks(
    view: TaskView = Query(default="all"),
    goal_id: str | None = Query(default=None),
    milestone_id: str | None = Query(default=None),
    status_filter: TaskStatus | None = Query(default=None, alias="status"),
    priority: TaskPriority | None = Query(default=None),
    origin: Literal["manual", "rule_engine"] | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    sort_by: TaskSortField = Query(default="scheduled_date"),
    sort_dir: SortDirection = Query(default="asc"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PaginatedResponse[TaskRead]:
    """List tasks with view, goal/milestone/priority/status filters, search, sorting, and pagination."""
    return task_service.list_tasks(
        db,
        current_user,
        view=view,
        goal_id=goal_id,
        milestone_id=milestone_id,
        status_filter=status_filter,
        priority=priority,
        origin=origin,
        q=q,
        sort_by=sort_by,
        sort_dir=sort_dir,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=TaskRead, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> TaskRead:
    return task_service.create_task(db, current_user, payload)


@router.get("/{task_id}", response_model=TaskRead)
def get_task(
    task_id: str,
    include_archived: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> TaskRead:
    return task_service.get_task(db, current_user, task_id, include_archived=include_archived)


@router.patch("/{task_id}", response_model=TaskRead)
def update_task(
    task_id: str,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> TaskRead:
    return task_service.update_task(db, current_user, task_id, payload)


@router.post("/{task_id}/reschedule", response_model=TaskRead)
def reschedule_task(
    task_id: str,
    payload: TaskRescheduleRequest,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> TaskRead:
    return task_service.reschedule_task(db, current_user, task_id, payload)


@router.post("/{task_id}/archive", response_model=TaskRead)
def archive_task(
    task_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> TaskRead:
    return task_service.archive_task(db, current_user, task_id)


@router.post("/{task_id}/restore", response_model=TaskRead)
def restore_task(
    task_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> TaskRead:
    return task_service.restore_task(db, current_user, task_id)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    task_service.delete_task(db, current_user, task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
