from fastapi import APIRouter

from app.api.v1.routers import (
    activity,
    analytics,
    auth_check,
    challenges,
    dashboard,
    goals,
    health,
    journal,
    milestones,
    planner,
    portfolio,
    profile,
    tasks,
)

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth_check.router)
api_v1_router.include_router(profile.router)
api_v1_router.include_router(dashboard.router)
api_v1_router.include_router(goals.router)
api_v1_router.include_router(milestones.router)
api_v1_router.include_router(tasks.router)
api_v1_router.include_router(planner.router)
api_v1_router.include_router(analytics.router)
api_v1_router.include_router(challenges.router)
api_v1_router.include_router(portfolio.router)
api_v1_router.include_router(journal.router)
api_v1_router.include_router(activity.router)
