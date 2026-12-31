from sqlalchemy.orm import Session

from app.core.security import AuthenticatedUser
from app.repositories.activity_repository import ActivityRepository
from app.schemas.activity import ActivityRecordRead
from app.schemas.common import PaginatedResponse
from app.services.progress_utils import parse_uuid_or_404


class ActivityService:
    def __init__(self, repo: ActivityRepository | None = None) -> None:
        self.repo = repo or ActivityRepository()

    def list_activity(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        limit: int = 20,
        offset: int = 0,
        goal_id: str | None = None,
    ) -> PaginatedResponse[ActivityRecordRead]:
        normalized_goal_id = parse_uuid_or_404(goal_id, "Goal not found") if goal_id else None
        rows, total = self.repo.list_recent(
            db,
            user_id=current_user.id,
            limit=limit,
            offset=offset,
            goal_id=normalized_goal_id,
        )
        return PaginatedResponse[ActivityRecordRead](
            items=[ActivityRecordRead.model_validate(row) for row in rows],
            total=total,
            limit=limit,
            offset=offset,
        )
