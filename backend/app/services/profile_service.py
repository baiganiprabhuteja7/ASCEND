from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.profile import Profile
from app.repositories.profile_repository import ProfileRepository
from app.schemas.profile import OnboardingCompleteRequest, ProfileUpdate


def _derive_default_name(current_user: AuthenticatedUser) -> str:
    if current_user.full_name and len(current_user.full_name.strip()) >= 2:
        return current_user.full_name.strip()[:120]
    if current_user.email and "@" in current_user.email:
        local = current_user.email.split("@", 1)[0].replace(".", " ").replace("_", " ").strip()
        if len(local) >= 2:
            return local[:120]
    return "Ascend Member"


class ProfileService:
    def __init__(self, repo: ProfileRepository | None = None) -> None:
        self.repo = repo or ProfileRepository()

    def get_or_initialize_profile(
        self,
        db: Session,
        current_user: AuthenticatedUser,
    ) -> Profile:
        return self.repo.get_or_create(
            db,
            user_id=current_user.id,
            email=(current_user.email or "").lower(),
            default_full_name=_derive_default_name(current_user),
        )

    def get_owned_profile(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        target_profile_id: str,
    ) -> Profile:
        profile = self.repo.get_by_id(
            db,
            user_id=current_user.id,
            target_id=target_profile_id,
        )
        if profile is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Profile not found",
            )
        return profile

    def update_profile(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        payload: ProfileUpdate,
    ) -> Profile:
        profile = self.get_or_initialize_profile(db, current_user)
        changes = payload.model_dump(exclude_unset=True)
        if not changes:
            return profile
        return self.repo.save_changes(
            db,
            user_id=current_user.id,
            profile=profile,
            changes=changes,
        )

    def complete_onboarding(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        payload: OnboardingCompleteRequest,
    ) -> Profile:
        profile = self.get_or_initialize_profile(db, current_user)
        was_completed = profile.onboarding_completed
        changes: dict[str, object] = {
            "timezone": payload.timezone,
            "learning_interests": payload.learning_interests,
            "growth_objectives": payload.growth_objectives,
            "default_weekly_hours": payload.default_weekly_hours,
            "preferred_learning_style": payload.preferred_learning_style,
            "theme": payload.theme,
            "onboarding_step": 4,
            "onboarding_completed": True,
        }
        if payload.full_name is not None:
            changes["full_name"] = payload.full_name

        activity = None
        if not was_completed:
            activity = ActivityRecord(
                user_id=current_user.id,
                event_type="onboarding_completed",
                entity_type="profile",
                entity_id=current_user.id,
                summary="Completed initial workspace onboarding",
                event_metadata={"theme": payload.theme, "weekly_hours": payload.default_weekly_hours},
            )

        return self.repo.save_changes(
            db,
            user_id=current_user.id,
            profile=profile,
            changes=changes,
            activity=activity,
        )
