from fastapi import APIRouter, Depends

from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.health import SessionCheckResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/session-check", response_model=SessionCheckResponse)
def session_check(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> SessionCheckResponse:
    """Protected endpoint verifying JWT validation and authenticated identity."""
    return SessionCheckResponse(
        authenticated=True,
        user_id=current_user.id,
        role=current_user.role,
    )
