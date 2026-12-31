from datetime import datetime
from typing import Any

from app.schemas.common import ORMModel


class ActivityRecordRead(ORMModel):
    id: str
    event_type: str
    entity_type: str
    entity_id: str | None
    goal_id: str | None
    summary: str
    event_metadata: dict[str, Any]
    occurred_at: datetime
