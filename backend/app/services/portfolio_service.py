from __future__ import annotations

from collections import defaultdict

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import commit_and_refresh, set_rls_context
from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.goal import Goal
from app.models.portfolio import Contribution, GoalSkill, Skill
from app.models.profile import new_uuid
from app.repositories.goal_repository import GoalRepository
from app.schemas.portfolio import (
    CompletedGoalShowcase,
    ContributionCreate,
    ContributionRead,
    ContributionUpdate,
    PortfolioSummaryRead,
    SkillCreate,
    SkillRead,
    SkillUpdate,
)
from app.services.progress_utils import parse_uuid_or_404


class PortfolioService:
    """Manages user-owned Skills, GoalSkill links, Contributions, and Portfolio Summary."""

    def __init__(self, goal_repo: GoalRepository | None = None) -> None:
        self.goal_repo = goal_repo or GoalRepository()

    def _require_owned_goal(self, db: Session, user_id: str, raw_goal_id: str) -> Goal:
        gid = parse_uuid_or_404(raw_goal_id, "Goal not found")
        goal = self.goal_repo.get_by_id(db, user_id=user_id, goal_id=gid)
        if goal is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
        return goal

    def _require_owned_skill(self, db: Session, user_id: str, raw_skill_id: str) -> Skill:
        sid = parse_uuid_or_404(raw_skill_id, "Skill not found")
        set_rls_context(db, user_id)
        skill = db.scalar(select(Skill).where(Skill.id == sid, Skill.user_id == user_id))
        if skill is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found")
        return skill

    def list_skills(self, db: Session, current_user: AuthenticatedUser) -> list[SkillRead]:
        set_rls_context(db, current_user.id)
        skills = list(
            db.scalars(
                select(Skill).where(Skill.user_id == current_user.id).order_by(Skill.name.asc())
            )
        )
        goal_links = list(
            db.scalars(select(GoalSkill).where(GoalSkill.user_id == current_user.id))
        )
        contribs = list(
            db.scalars(select(Contribution).where(Contribution.user_id == current_user.id))
        )
        goals_per_skill: dict[str, int] = defaultdict(int)
        contribs_per_skill: dict[str, int] = defaultdict(int)
        for gl in goal_links:
            goals_per_skill[gl.skill_id] += 1
        for c in contribs:
            if c.skill_id:
                contribs_per_skill[c.skill_id] += 1

        return [
            SkillRead.model_validate(s).model_copy(
                update={
                    "linked_goals_count": goals_per_skill.get(s.id, 0),
                    "contributions_count": contribs_per_skill.get(s.id, 0),
                }
            )
            for s in skills
        ]

    def create_skill(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        payload: SkillCreate,
    ) -> SkillRead:
        set_rls_context(db, current_user.id)
        dup = db.scalar(
            select(Skill).where(
                Skill.user_id == current_user.id,
                func.lower(func.btrim(Skill.name)) == payload.name.strip().lower(),
            )
        )
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A skill with this name already exists.",
            )
        skill = Skill(
            id=new_uuid(),
            user_id=current_user.id,
            name=payload.name,
            category=payload.category,
            proficiency=payload.proficiency,
        )
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="skill_added",
            entity_type="skill",
            entity_id=skill.id,
            summary=f"Added skill '{skill.name}'",
        )
        db.add(skill)
        db.flush()
        db.add(activity)
        commit_and_refresh(db, skill)
        return SkillRead.model_validate(skill)

    def update_skill(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_skill_id: str,
        payload: SkillUpdate,
    ) -> SkillRead:
        skill = self._require_owned_skill(db, current_user.id, raw_skill_id)
        fields = payload.model_fields_set
        if "name" in fields and payload.name is not None:
            dup = db.scalar(
                select(Skill).where(
                    Skill.user_id == current_user.id,
                    Skill.id != skill.id,
                    func.lower(func.btrim(Skill.name)) == payload.name.strip().lower(),
                )
            )
            if dup is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="A skill with this name already exists.",
                )
            skill.name = payload.name
        if "category" in fields and payload.category is not None:
            skill.category = payload.category
        if "proficiency" in fields and payload.proficiency is not None:
            skill.proficiency = payload.proficiency
        commit_and_refresh(db, skill)
        return SkillRead.model_validate(skill)

    def delete_skill(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_skill_id: str,
    ) -> None:
        skill = self._require_owned_skill(db, current_user.id, raw_skill_id)
        db.delete(skill)
        db.commit()

    def attach_skill_to_goal(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
        raw_skill_id: str,
    ) -> None:
        goal = self._require_owned_goal(db, current_user.id, raw_goal_id)
        skill = self._require_owned_skill(db, current_user.id, raw_skill_id)
        existing = db.scalar(
            select(GoalSkill).where(
                GoalSkill.goal_id == goal.id,
                GoalSkill.skill_id == skill.id,
                GoalSkill.user_id == current_user.id,
            )
        )
        if existing is None:
            link = GoalSkill(goal_id=goal.id, skill_id=skill.id, user_id=current_user.id)
            db.add(link)
            db.commit()

    def detach_skill_from_goal(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
        raw_skill_id: str,
    ) -> None:
        goal = self._require_owned_goal(db, current_user.id, raw_goal_id)
        skill = self._require_owned_skill(db, current_user.id, raw_skill_id)
        existing = db.scalar(
            select(GoalSkill).where(
                GoalSkill.goal_id == goal.id,
                GoalSkill.skill_id == skill.id,
                GoalSkill.user_id == current_user.id,
            )
        )
        if existing is not None:
            db.delete(existing)
            db.commit()

    def list_goal_skills(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
    ) -> list[SkillRead]:
        goal = self._require_owned_goal(db, current_user.id, raw_goal_id)
        links = list(
            db.scalars(
                select(GoalSkill).where(
                    GoalSkill.user_id == current_user.id,
                    GoalSkill.goal_id == goal.id,
                )
            )
        )
        skill_ids = [l.skill_id for l in links]
        if not skill_ids:
            return []
        skills = list(
            db.scalars(
                select(Skill).where(Skill.user_id == current_user.id, Skill.id.in_(skill_ids))
            )
        )
        return [SkillRead.model_validate(s) for s in skills]

    def _hydrate_contributions(
        self,
        db: Session,
        user_id: str,
        items: list[Contribution],
    ) -> list[ContributionRead]:
        goals = self.goal_repo.list_all(db, user_id=user_id, include_archived=True)
        skills = list(db.scalars(select(Skill).where(Skill.user_id == user_id)))
        goal_map = {g.id: g.title for g in goals}
        skill_map = {s.id: s.name for s in skills}
        return [
            ContributionRead.model_validate(c).model_copy(
                update={
                    "goal_title": goal_map.get(c.goal_id) if c.goal_id else None,
                    "skill_name": skill_map.get(c.skill_id) if c.skill_id else None,
                }
            )
            for c in items
        ]

    def list_contributions(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        *,
        goal_id: str | None = None,
        category: str | None = None,
    ) -> list[ContributionRead]:
        set_rls_context(db, current_user.id)
        stmt = select(Contribution).where(Contribution.user_id == current_user.id)
        if goal_id:
            gid = parse_uuid_or_404(goal_id, "Goal not found")
            stmt = stmt.where(Contribution.goal_id == gid)
        if category:
            stmt = stmt.where(func.lower(Contribution.category) == category.strip().lower())
        rows = list(db.scalars(stmt.order_by(Contribution.occurred_on.desc(), Contribution.created_at.desc())))
        return self._hydrate_contributions(db, current_user.id, rows)

    def create_contribution(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        payload: ContributionCreate,
    ) -> ContributionRead:
        goal_id = None
        if payload.goal_id:
            goal_id = self._require_owned_goal(db, current_user.id, payload.goal_id).id
        skill_id = None
        if payload.skill_id:
            skill_id = self._require_owned_skill(db, current_user.id, payload.skill_id).id

        set_rls_context(db, current_user.id)
        contrib = Contribution(
            id=new_uuid(),
            user_id=current_user.id,
            goal_id=goal_id,
            skill_id=skill_id,
            title=payload.title,
            description=payload.description,
            category=payload.category,
            impact_summary=payload.impact_summary,
            evidence_url=payload.evidence_url,
            occurred_on=payload.occurred_on,
        )
        if payload.occurred_on is None:
            from datetime import date

            contrib.occurred_on = date.today()
        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="contribution_logged",
            entity_type="contribution",
            entity_id=contrib.id,
            goal_id=goal_id,
            summary=f"Logged impact contribution '{contrib.title}'",
        )
        db.add(contrib)
        db.flush()
        db.add(activity)
        commit_and_refresh(db, contrib)
        return self._hydrate_contributions(db, current_user.id, [contrib])[0]

    def update_contribution(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_id: str,
        payload: ContributionUpdate,
    ) -> ContributionRead:
        cid = parse_uuid_or_404(raw_id, "Contribution not found")
        set_rls_context(db, current_user.id)
        contrib = db.scalar(
            select(Contribution).where(Contribution.id == cid, Contribution.user_id == current_user.id)
        )
        if contrib is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contribution not found")

        fields = payload.model_fields_set
        if "goal_id" in fields:
            contrib.goal_id = (
                self._require_owned_goal(db, current_user.id, payload.goal_id).id
                if payload.goal_id
                else None
            )
        if "skill_id" in fields:
            contrib.skill_id = (
                self._require_owned_skill(db, current_user.id, payload.skill_id).id
                if payload.skill_id
                else None
            )
        for attr in ("title", "description", "category", "impact_summary", "evidence_url", "occurred_on"):
            if attr in fields:
                val = getattr(payload, attr)
                if attr in ("title", "description", "category", "impact_summary", "occurred_on") and val is None:
                    continue
                setattr(contrib, attr, val)
        commit_and_refresh(db, contrib)
        return self._hydrate_contributions(db, current_user.id, [contrib])[0]

    def delete_contribution(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_id: str,
    ) -> None:
        cid = parse_uuid_or_404(raw_id, "Contribution not found")
        set_rls_context(db, current_user.id)
        contrib = db.scalar(
            select(Contribution).where(Contribution.id == cid, Contribution.user_id == current_user.id)
        )
        if contrib is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contribution not found")
        db.delete(contrib)
        db.commit()

    def get_portfolio_summary(
        self,
        db: Session,
        current_user: AuthenticatedUser,
    ) -> PortfolioSummaryRead:
        skills = self.list_skills(db, current_user)
        contributions = self.list_contributions(db, current_user)
        set_rls_context(db, current_user.id)
        completed_goals = self.goal_repo.list_all(
            db, user_id=current_user.id, status="completed", include_archived=False
        )
        links = list(db.scalars(select(GoalSkill).where(GoalSkill.user_id == current_user.id)))
        skill_name_map = {s.id: s.name for s in skills}
        skills_for_goal: dict[str, list[str]] = defaultdict(list)
        for l in links:
            if l.skill_id in skill_name_map:
                skills_for_goal[l.goal_id].append(skill_name_map[l.skill_id])

        showcases = [
            CompletedGoalShowcase(
                id=g.id,
                title=g.title,
                category=g.category,
                priority=g.priority,
                target_date=g.target_date,
                updated_at=g.updated_at,
                linked_skills=sorted(skills_for_goal.get(g.id, [])),
            )
            for g in completed_goals
        ]

        return PortfolioSummaryRead(
            skills=skills,
            contributions=contributions,
            completed_goals=showcases,
            total_skills=len(skills),
            total_contributions=len(contributions),
            total_completed_goals=len(showcases),
        )
