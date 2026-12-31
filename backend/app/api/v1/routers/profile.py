from fastapi import APIRouter, Depends, Response, status
from fastapi.encoders import jsonable_encoder
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.profile import OnboardingCompleteRequest, ProfileRead, ProfileUpdate
from app.services.profile_service import ProfileService

router = APIRouter(prefix="/profile", tags=["profile"])
profile_service = ProfileService()


@router.get("", response_model=ProfileRead)
def get_my_profile(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProfileRead:
    """Return the authenticated user's profile, initializing it on first access."""
    profile = profile_service.get_or_initialize_profile(db, current_user)
    return ProfileRead.model_validate(profile)


@router.get("/export")
def export_my_data(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, object]:
    """Export all persisted personal workspace records as JSON."""
    return jsonable_encoder(profile_service.export_user_data(db, current_user))


@router.get("/{profile_id}", response_model=ProfileRead)
def get_profile_by_id(
    profile_id: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProfileRead:
    """Return a profile only if owned by the authenticated user; 404 otherwise."""
    profile = profile_service.get_owned_profile(db, current_user, profile_id)
    return ProfileRead.model_validate(profile)


@router.patch("", response_model=ProfileRead)
def update_my_profile(
    payload: ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProfileRead:
    """Update profile preferences or persist partial onboarding progress."""
    profile = profile_service.update_profile(db, current_user, payload)
    return ProfileRead.model_validate(profile)


@router.post("/onboarding", response_model=ProfileRead)
def complete_onboarding(
    payload: OnboardingCompleteRequest,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProfileRead:
    """Persist final onboarding selections and mark onboarding complete."""
    profile = profile_service.complete_onboarding(db, current_user, payload)
    return ProfileRead.model_validate(profile)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_account(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    """Permanently delete the user's profile and all cascading workspace data."""
    profile_service.delete_account_data(db, current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
