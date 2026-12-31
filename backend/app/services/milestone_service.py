from datetime import date, datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.goal import Goal, Milestone
from app.repositories.goal_repository import GoalRepository
from app.repositories.milestone_repository import MilestoneRepository
from app.repositories.profile_repository import ProfileRepository
from app.schemas.goal import MilestoneCreate, MilestoneRead, MilestoneReorderRequest, MilestoneUpdate
from app.services.profile_service import ProfileService
from app.services.progress_utils import (
    compute_progress_metrics,
    parse_uuid_or_404,
    resolve_user_datetime,
)


class MilestoneService:
    def __init__(
        self,
        milestone_repo: MilestoneRepository | None = None,
        goal_repo: GoalRepository | None = None,
        profile_service: ProfileService | None = None,
    ) -> None:
        self.milestone_repo = milestone_repo or MilestoneRepository()
        self.goal_repo = goal_repo or GoalRepository()
        self.profile_service = profile_service or ProfileService(ProfileRepository())

    def _user_today(self, db: Session, current_user: AuthenticatedUser) -> date:
        profile = self.profile_service.get_or_initialize_profile(db, current_user)
        today, _ = resolve_user_datetime(profile.timezone)
        return today

    def _require_owned_goal(self, db: Session, current_user: AuthenticatedUser, raw_goal_id: str) -> Goal:
        goal_id = parse_uuid_or_404(raw_goal_id, "Goal not found")
        goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=goal_id)
        if goal is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
        return goal

    def _require_owned_milestone(
        self, db: Session, current_user: AuthenticatedUser, raw_milestone_id: str
    ) -> Milestone:
        milestone_id = parse_uuid_or_404(raw_milestone_id, "Milestone not found")
        milestone = self.milestone_repo.get_by_id(
            db, user_id=current_user.id, milestone_id=milestone_id
        )
        if milestone is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found")
        return milestone

    def _hydrate(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        milestone: Milestone,
        today: date,
    ) -> MilestoneRead:
        tasks = [
            task
            for task in self.goal_repo.load_tasks_for_goals(
                db, user_id=current_user.id, goal_ids=[milestone.goal_id]
            )
            if task.milestone_id == milestone.id
        ]
        metrics = compute_progress_metrics(tasks, today)
        return MilestoneRead.model_validate(milestone).model_copy(
            update={
                "total_tasks": metrics.total_tasks,
                "completed_tasks": metrics.completed_tasks,
                "progress_percent": metrics.progress_percent,
                "estimated_minutes_total": metrics.estimated_minutes_total,
            }
        )

    def create_milestone(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
        payload: MilestoneCreate,
    ) -> MilestoneRead:
        today = self._user_today(db, current_user)
        goal = self._require_owned_goal(db, current_user, raw_goal_id)
        if goal.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Cannot add milestones to an archived goal.",
            )

        existing = self.milestone_repo.list_active_for_goal(
            db, user_id=current_user.id, goal_id=goal.id
        )
        target_seq = payload.sequence if payload.sequence is not None else len(existing) + 1
        target_seq = max(1, min(target_seq, len(existing) + 1))

        # Shift any existing active milestones at or after target_seq cleanly so ordering stays contiguous.
        for item in existing:
            if item.sequence >= target_seq:
                item.sequence += 1

        milestone = Milestone(
            goal_id=goal.id,
            user_id=current_user.id,
            plan_revision_id=None,
            title=payload.title,
            description=payload.description,
            sequence=target_seq,
            target_date=payload.target_date,
            origin="manual",
            is_archived=False,
        )
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="milestone_created",
            entity_type="milestone",
            goal_id=goal.id,
            summary=f"Added milestone '{payload.title}' to {goal.title}",
        )
        created = self.milestone_repo.create(
            db, user_id=current_user.id, milestone=milestone, activity=activity
        )
        return self._hydrate(db, current_user, created, today)

    def update_milestone(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_milestone_id: str,
        payload: MilestoneUpdate,
    ) -> MilestoneRead:
        today = self._user_today(db, current_user)
        milestone = self._require_owned_milestone(db, current_user, raw_milestone_id)
        if milestone.is_archived:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Archived milestones cannot be edited.",
            )

        changes = payload.model_dump(exclude_unset=True)
        if not changes:
            return self._hydrate(db, current_user, milestone, today)

        new_seq = changes.pop("sequence", None)
        for field, value in changes.items():
            setattr(milestone, field, value)

        if new_seq is not None:
            siblings = [
                item
                for item in self.milestone_repo.list_active_for_goal(
                    db, user_id=current_user.id, goal_id=milestone.goal_id
                )
                if item.id != milestone.id
            ]
            clamped = max(1, min(new_seq, len(siblings) + 1))
            siblings.insert(clamped - 1, milestone)
            self.milestone_repo.save_reordered(
                db,
                user_id=current_user.id,
                milestones=siblings,
                activity=ActivityRecord(
                    user_id=current_user.id,
                    event_type="milestone_updated",
                    entity_type="milestone",
                    entity_id=milestone.id,
                    goal_id=milestone.goal_id,
                    summary=f"Updated milestone '{milestone.title}'",
                ),
            )
        else:
            self.milestone_repo.save(
                db,
                user_id=current_user.id,
                milestone=milestone,
                activity=ActivityRecord(
                    user_id=current_user.id,
                    event_type="milestone_updated",
                    entity_type="milestone",
                    entity_id=milestone.id,
                    goal_id=milestone.goal_id,
                    summary=f"Updated milestone '{milestone.title}'",
                ),
            )

        return self._hydrate(db, current_user, milestone, today)

    def reorder_milestones(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
        payload: MilestoneReorderRequest,
    ) -> list[MilestoneRead]:
        today = self._user_today(db, current_user)
        goal = self._require_owned_goal(db, current_user, raw_goal_id)
        active = self.milestone_repo.list_active_for_goal(
            db, user_id=current_user.id, goal_id=goal.id
        )
        by_id = {item.id: item for item in active}

        normalized_ids = [parse_uuid_or_404(mid, "Milestone not found") for mid in payload.milestone_ids]
        if len(set(normalized_ids)) != len(active) or set(normalized_ids) != set(by_id.keys()):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Reorder list must contain every active milestone for this goal exactly once.",
            )

        ordered = [by_id[mid] for mid in normalized_ids]
        saved = self.milestone_repo.save_reordered(
            db,
            user_id=current_user.id,
            milestones=ordered,
            activity=ActivityRecord(
                user_id=current_user.id,
                event_type="milestones_reordered",
                entity_type="goal",
                entity_id=goal.id,
                goal_id=goal.id,
                summary=f"Reordered milestones for {goal.title}",
            ),
        )
        tasks = self.goal_repo.load_tasks_for_goals(db, user_id=current_user.id, goal_ids=[goal.id])
        return [
            MilestoneRead.model_validate(item).model_copy(
                update={
                    "total_tasks": (m := compute_progress_metrics([t for t in tasks if t.milestone_id == item.id], today)).total_tasks,
                    "completed_tasks": m.completed_tasks,
                    "progress_percent": m.progress_percent,
                    "estimated_minutes_total": m.estimated_minutes_total,
                }
            )
            for item in saved
        ]

    def archive_milestone(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_milestone_id: str,
    ) -> MilestoneRead:
        today = self._user_today(db, current_user)
        milestone = self._require_owned_milestone(db, current_user, raw_milestone_id)
        if milestone.is_archived:
            return self._hydrate(db, current_user, milestone, today)

        remaining = [
            item
            for item in self.milestone_repo.list_active_for_goal(
                db, user_id=current_user.id, goal_id=milestone.goal_id
            )
            if item.id != milestone.id
        ]
        archived = self.milestone_repo.archive_and_unlink_tasks(
            db,
            user_id=current_user.id,
            milestone=milestone,
            archived_at=datetime.now(timezone.utc),
            remaining_active=remaining,
            activity=ActivityRecord(
                user_id=current_user.id,
                event_type="milestone_archived",
                entity_type="milestone",
                entity_id=milestone.id,
                goal_id=milestone.goal_id,
                summary=f"Archived milestone '{milestone.title}' (tasks preserved)",
            ),
        )
        return self._hydrate(db, current_user, archived, today)

    def delete_milestone(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_milestone_id: str,
    ) -> None:
        milestone = self._require_owned_milestone(db, current_user, raw_milestone_id)
        remaining = [
            item
            for item in self.milestone_repo.list_active_for_goal(
                db, user_id=current_user.id, goal_id=milestone.goal_id
            )
            if item.id != milestone.id
        ]
        self.milestone_repo.delete_and_resequence(
            db,
            user_id=current_user.id,
            milestone=milestone,
            remaining_active=remaining,
            activity=ActivityRecord(
                user_id=current_user.id,
                event_type="milestone_deleted",
                entity_type="milestone",
                entity_id=milestone.id,
                goal_id=milestone.goal_id,
                summary=f"Deleted milestone '{milestone.title}' (tasks preserved)",
            ),
        )
