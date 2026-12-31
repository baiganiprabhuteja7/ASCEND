from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import TrimmedStr, UUIDStr
from app.schemas.goal import TaskInlineRead

TaskPriority = Literal["low", "medium", "high"]
TaskStatus = Literal["todo", "in_progress", "completed", "archived"]
TaskView = Literal["all", "today", "week", "upcoming", "overdue", "completed", "archived"]
TaskSortField = Literal["scheduled_date", "due_date", "priority", "created_at", "updated_at"]

TaskRead = TaskInlineRead


class TaskCreate(BaseModel):
    goal_id: UUIDStr
    milestone_id: UUIDStr | None = None
    depends_on_task_id: UUIDStr | None = None
    title: TrimmedStr = Field(min_length=3, max_length=160)
    description: TrimmedStr = Field(default="", max_length=2000)
    priority: TaskPriority = "medium"
    status: Literal["todo", "in_progress"] = "todo"
    scheduled_date: date | None = None
    due_date: date | None = None
    estimated_minutes: int | None = Field(default=None, ge=1, le=1440)
    completion_criteria: TrimmedStr | None = Field(default=None, max_length=1000)


class TaskUpdate(BaseModel):
    goal_id: UUIDStr | None = None
    milestone_id: UUIDStr | None = None
    depends_on_task_id: UUIDStr | None = None
    title: TrimmedStr | None = Field(default=None, min_length=3, max_length=160)
    description: TrimmedStr | None = Field(default=None, max_length=2000)
    priority: TaskPriority | None = None
    status: Literal["todo", "in_progress", "completed"] | None = None
    scheduled_date: date | None = None
    due_date: date | None = None
    estimated_minutes: int | None = Field(default=None, ge=1, le=1440)
    actual_minutes: int | None = Field(default=None, ge=1, le=1440)
    completion_criteria: TrimmedStr | None = Field(default=None, max_length=1000)


class TaskRescheduleRequest(BaseModel):
    mode: Literal["explicit", "next_available_slot"] = "explicit"
    scheduled_date: date | None = None
    due_date: date | None = None
