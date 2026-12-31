from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.analytics import AnalyticsOverviewResponse
from app.services.analytics_service import AnalyticsService

router = APIRouter(prefix="/analytics", tags=["analytics"])
analytics_service = AnalyticsService()


@router.get("/overview", response_model=AnalyticsOverviewResponse)
def get_analytics_overview(
    weeks: int = Query(default=8, ge=4, le=26),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AnalyticsOverviewResponse:
    """Return real DB-derived growth analytics, schedule health, and weekly trends."""
    return analytics_service.get_overview(db, current_user, weeks=weeks)
