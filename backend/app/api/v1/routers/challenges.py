from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.challenge import (
    ChallengeCategory,
    ChallengeJoinRequest,
    ChallengeParticipationRead,
    ChallengeParticipationUpdate,
    ChallengeWithParticipationRead,
)
from app.services.challenge_service import ChallengeService

router = APIRouter(prefix="/challenges", tags=["challenges"])
challenge_service = ChallengeService()


@router.get("", response_model=list[ChallengeWithParticipationRead])
def list_challenges(
    category: ChallengeCategory | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[ChallengeWithParticipationRead]:
    """List curated challenges along with user's active & historical participations."""
    return challenge_service.list_challenges(db, current_user, category=category)


@router.post("/{challenge_id}/join", response_model=ChallengeParticipationRead, status_code=201)
def join_challenge(
    challenge_id: str,
    payload: ChallengeJoinRequest,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChallengeParticipationRead:
    """Join an active curated challenge."""
    return challenge_service.join_challenge(db, current_user, challenge_id, payload)


@router.patch("/participations/{participant_id}", response_model=ChallengeParticipationRead)
def update_challenge_participation(
    participant_id: str,
    payload: ChallengeParticipationUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChallengeParticipationRead:
    """Update completed steps, reflection notes, linked goal, or completion status."""
    return challenge_service.update_participation(db, current_user, participant_id, payload)
