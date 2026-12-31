from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import commit_and_refresh, set_rls_context
from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.challenge import Challenge, ChallengeParticipant
from app.models.goal import Goal
from app.models.profile import new_uuid
from app.repositories.goal_repository import GoalRepository
from app.schemas.challenge import (
    ChallengeCategory,
    ChallengeJoinRequest,
    ChallengeParticipationRead,
    ChallengeParticipationUpdate,
    ChallengeStepItem,
    ChallengeWithParticipationRead,
)
from app.services.progress_utils import parse_uuid_or_404


class ChallengeService:
    """Manages curated challenges and user-owned participation history."""

    def __init__(self, goal_repo: GoalRepository | None = None) -> None:
        self.goal_repo = goal_repo or GoalRepository()

    def _hydrate_participation(
        self,
        part: ChallengeParticipant,
        goal_titles: dict[str, str],
    ) -> ChallengeParticipationRead:
        base = ChallengeParticipationRead.model_validate(part)
        return base.model_copy(
            update={
                "linked_goal_title": goal_titles.get(part.linked_goal_id) if part.linked_goal_id else None,
            }
        )

    def list_challenges(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        category: ChallengeCategory | None = None,
    ) -> list[ChallengeWithParticipationRead]:
        set_rls_context(db, current_user.id)
        stmt = select(Challenge).where(Challenge.is_active.is_(True))
        if category:
            stmt = stmt.where(Challenge.category == category)
        challenges = list(db.scalars(stmt.order_by(Challenge.category.asc(), Challenge.duration_days.asc())))

        participations = list(
            db.scalars(
                select(ChallengeParticipant)
                .where(ChallengeParticipant.user_id == current_user.id)
                .order_by(ChallengeParticipant.joined_at.desc())
            )
        )
        goals = self.goal_repo.list_all(db, user_id=current_user.id, include_archived=True)
        goal_titles = {g.id: g.title for g in goals}

        parts_by_challenge: dict[str, list[ChallengeParticipant]] = defaultdict(list)
        for p in participations:
            parts_by_challenge[p.challenge_id].append(p)

        results: list[ChallengeWithParticipationRead] = []
        for ch in challenges:
            ch_parts = parts_by_challenge.get(ch.id, [])
            active = next((p for p in ch_parts if p.status == "active"), None)
            history = [self._hydrate_participation(p, goal_titles) for p in ch_parts]
            results.append(
                ChallengeWithParticipationRead(
                    id=ch.id,
                    slug=ch.slug,
                    category=ch.category,  # type: ignore[arg-type]
                    title=ch.title,
                    description=ch.description,
                    difficulty=ch.difficulty,
                    duration_days=ch.duration_days,
                    steps=[ChallengeStepItem(**s) for s in (ch.steps or [])],
                    active_participation=(
                        self._hydrate_participation(active, goal_titles) if active else None
                    ),
                    history=history,
                )
            )
        return results

    def join_challenge(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_challenge_id: str,
        payload: ChallengeJoinRequest,
    ) -> ChallengeParticipationRead:
        ch_id = parse_uuid_or_404(raw_challenge_id, "Challenge not found")
        set_rls_context(db, current_user.id)
        challenge = db.scalar(
            select(Challenge).where(Challenge.id == ch_id, Challenge.is_active.is_(True))
        )
        if challenge is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Challenge not found")

        linked_goal: Goal | None = None
        if payload.linked_goal_id:
            gid = parse_uuid_or_404(payload.linked_goal_id, "Goal not found")
            linked_goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=gid)
            if linked_goal is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")

        existing_active = db.scalar(
            select(ChallengeParticipant).where(
                ChallengeParticipant.user_id == current_user.id,
                ChallengeParticipant.challenge_id == ch_id,
                ChallengeParticipant.status == "active",
            )
        )
        if existing_active is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You already have an active participation for this challenge.",
            )

        part = ChallengeParticipant(
            id=new_uuid(),
            challenge_id=ch_id,
            user_id=current_user.id,
            linked_goal_id=linked_goal.id if linked_goal else None,
            status="active",
            completed_step_ids=[],
            reflection_notes="",
        )
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="challenge_joined",
            entity_type="challenge_participant",
            entity_id=part.id,
            goal_id=linked_goal.id if linked_goal else None,
            summary=f"Joined challenge '{challenge.title}'",
            event_metadata={"category": challenge.category},
        )
        db.add(part)
        db.flush()
        db.add(activity)
        commit_and_refresh(db, part)
        return self._hydrate_participation(
            part, {linked_goal.id: linked_goal.title} if linked_goal else {}
        )

    def update_participation(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_participant_id: str,
        payload: ChallengeParticipationUpdate,
    ) -> ChallengeParticipationRead:
        pid = parse_uuid_or_404(raw_participant_id, "Challenge participation not found")
        set_rls_context(db, current_user.id)
        part = db.scalar(
            select(ChallengeParticipant).where(
                ChallengeParticipant.id == pid,
                ChallengeParticipant.user_id == current_user.id,
            )
        )
        if part is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Challenge participation not found",
            )

        challenge = db.scalar(select(Challenge).where(Challenge.id == part.challenge_id))
        valid_step_ids = {s["id"] for s in (challenge.steps if challenge else []) if "id" in s}

        fields = payload.model_fields_set
        if "completed_step_ids" in fields and payload.completed_step_ids is not None:
            part.completed_step_ids = [sid for sid in dict.fromkeys(payload.completed_step_ids) if sid in valid_step_ids]
        if "reflection_notes" in fields and payload.reflection_notes is not None:
            part.reflection_notes = payload.reflection_notes
        if "linked_goal_id" in fields:
            if payload.linked_goal_id is None:
                part.linked_goal_id = None
            else:
                gid = parse_uuid_or_404(payload.linked_goal_id, "Goal not found")
                goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=gid)
                if goal is None:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
                part.linked_goal_id = goal.id

        prev_status = part.status
        if "status" in fields and payload.status is not None:
            part.status = payload.status
            if payload.status == "completed":
                part.completed_at = datetime.now(timezone.utc)
            elif payload.status == "active":
                part.completed_at = None

        activity: ActivityRecord | None = None
        if prev_status != part.status and part.status in ("completed", "abandoned"):
            event_type = "challenge_completed" if part.status == "completed" else "challenge_abandoned"
            ch_title = challenge.title if challenge else "challenge"
            activity = ActivityRecord(
                user_id=current_user.id,
                event_type=event_type,
                entity_type="challenge_participant",
                entity_id=part.id,
                goal_id=part.linked_goal_id,
                summary=f"{'Completed' if part.status == 'completed' else 'Left'} challenge '{ch_title}'",
            )
            db.add(activity)

        commit_and_refresh(db, part)
        goals = self.goal_repo.list_all(db, user_id=current_user.id, include_archived=True)
        return self._hydrate_participation(part, {g.id: g.title for g in goals})
