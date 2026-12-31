from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import inspect as sa_inspect, select
from sqlalchemy.orm import Session

from app.core.database import set_rls_context
from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.challenge import ChallengeParticipant
from app.models.goal import Goal, Milestone, PlanRevision
from app.models.journal import JournalEntry
from app.models.portfolio import Contribution, GoalSkill, Skill
from app.models.profile import Profile
from app.models.task import Task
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

    def export_user_data(self, db: Session, current_user: AuthenticatedUser) -> dict[str, object]:
        """Export all persisted records owned by the authenticated user."""
        profile = self.get_or_initialize_profile(db, current_user)
        set_rls_context(db, current_user.id)
        uid = current_user.id
        goals = list(db.scalars(select(Goal).where(Goal.user_id == uid)))
        revisions = list(db.scalars(select(PlanRevision).where(PlanRevision.user_id == uid)))
        milestones = list(db.scalars(select(Milestone).where(Milestone.user_id == uid)))
        tasks = list(db.scalars(select(Task).where(Task.user_id == uid)))
        skills = list(db.scalars(select(Skill).where(Skill.user_id == uid)))
        goal_skills = list(db.scalars(select(GoalSkill).where(GoalSkill.user_id == uid)))
        contributions = list(db.scalars(select(Contribution).where(Contribution.user_id == uid)))
        journal = list(db.scalars(select(JournalEntry).where(JournalEntry.user_id == uid)))
        challenges = list(
            db.scalars(select(ChallengeParticipant).where(ChallengeParticipant.user_id == uid))
        )
        activity = list(db.scalars(select(ActivityRecord).where(ActivityRecord.user_id == uid)))

        def _row(obj: object) -> dict[str, object]:
            return {
                attr.key: getattr(obj, attr.key)
                for attr in sa_inspect(obj.__class__).mapper.column_attrs
            }

        return {
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "profile": _row(profile),
            "goals": [_row(g) for g in goals],
            "plan_revisions": [_row(r) for r in revisions],
            "milestones": [_row(m) for m in milestones],
            "tasks": [_row(t) for t in tasks],
            "skills": [_row(s) for s in skills],
            "goal_skills": [_row(gs) for gs in goal_skills],
            "contributions": [_row(c) for c in contributions],
            "journal_entries": [_row(j) for j in journal],
            "challenge_participations": [_row(cp) for cp in challenges],
            "activity_records": [_row(a) for a in activity],
        }

    def delete_account_data(self, db: Session, current_user: AuthenticatedUser) -> None:
        """Delete the user's profile and cascade all user-owned workspace records."""
        profile = self.get_or_initialize_profile(db, current_user)
        set_rls_context(db, current_user.id)
        db.delete(profile)
        db.commit()
