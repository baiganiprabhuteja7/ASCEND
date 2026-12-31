from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import commit_and_refresh, set_rls_context
from app.models.activity import ActivityRecord
from app.models.profile import Profile


class ProfileRepository:
    """Encapsulates RLS-aware profile and onboarding persistence."""

    def get_by_id(self, db: Session, *, user_id: str, target_id: str) -> Profile | None:
        set_rls_context(db, user_id)
        return db.scalar(
            select(Profile).where(Profile.id == target_id, Profile.id == user_id)
        )

    def get_or_create(
        self,
        db: Session,
        *,
        user_id: str,
        email: str,
        default_full_name: str,
    ) -> Profile:
        set_rls_context(db, user_id)
        existing = db.scalar(select(Profile).where(Profile.id == user_id))
        if existing is not None:
            return existing

        profile = Profile(
            id=user_id,
            email=email,
            full_name=default_full_name,
        )
        db.add(profile)
        try:
            commit_and_refresh(db, profile)
        except IntegrityError:
            db.rollback()
            set_rls_context(db, user_id)
            existing_after_race = db.scalar(select(Profile).where(Profile.id == user_id))
            if existing_after_race is not None:
                return existing_after_race
            raise
        return profile

    def save_changes(
        self,
        db: Session,
        *,
        user_id: str,
        profile: Profile,
        changes: dict[str, object],
        activity: ActivityRecord | None = None,
    ) -> Profile:
        set_rls_context(db, user_id)
        for field, value in changes.items():
            setattr(profile, field, value)
        if activity is not None:
            db.add(activity)
        commit_and_refresh(db, profile)
        return profile
