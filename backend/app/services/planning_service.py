from __future__ import annotations

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import set_rls_context
from app.core.security import AuthenticatedUser
from app.models.activity import ActivityRecord
from app.models.goal import Goal, Milestone, PlanRevision
from app.models.profile import new_uuid
from app.models.task import Task
from app.repositories.goal_repository import GoalRepository
from app.repositories.profile_repository import ProfileRepository
from app.schemas.goal import MilestoneRead, TaskInlineRead
from app.schemas.planner import (
    CapacityMode,
    GoalPlanRead,
    PlanGenerateRequest,
    PlanGenerateResponse,
    PlanRevisionRead,
)
from app.services.goal_service import hydrate_task_inline
from app.services.planning_engine import build_deterministic_plan
from app.services.profile_service import ProfileService
from app.services.progress_utils import parse_uuid_or_404, reconcile_goal_status, resolve_user_datetime


class PlanningService:
    """Transactional persistence layer for the deterministic Python planning engine."""

    def __init__(
        self,
        goal_repo: GoalRepository | None = None,
        profile_service: ProfileService | None = None,
    ) -> None:
        self.goal_repo = goal_repo or GoalRepository()
        self.profile_service = profile_service or ProfileService(ProfileRepository())

    def _require_owned_goal(self, db: Session, current_user: AuthenticatedUser, raw_goal_id: str) -> Goal:
        goal_id = parse_uuid_or_404(raw_goal_id, "Goal not found")
        goal = self.goal_repo.get_by_id(db, user_id=current_user.id, goal_id=goal_id)
        if goal is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
        return goal

    def _load_revisions(self, db: Session, user_id: str, goal_id: str) -> list[PlanRevision]:
        set_rls_context(db, user_id)
        return list(
            db.scalars(
                select(PlanRevision)
                .where(PlanRevision.user_id == user_id, PlanRevision.goal_id == goal_id)
                .order_by(PlanRevision.version.desc())
            )
        )

    def _load_other_active_tasks(self, db: Session, user_id: str, goal_id: str) -> list[Task]:
        set_rls_context(db, user_id)
        return list(
            db.scalars(
                select(Task).where(
                    Task.user_id == user_id,
                    Task.goal_id != goal_id,
                    Task.status.notin_(["completed", "archived"]),
                )
            )
        )

    def list_revisions(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
    ) -> list[PlanRevisionRead]:
        goal = self._require_owned_goal(db, current_user, raw_goal_id)
        revisions = self._load_revisions(db, current_user.id, goal.id)
        return [PlanRevisionRead.model_validate(rev) for rev in revisions]

    def get_goal_plan(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
    ) -> GoalPlanRead:
        profile = self.profile_service.get_or_initialize_profile(db, current_user)
        today, _ = resolve_user_datetime(profile.timezone)
        goal = self._require_owned_goal(db, current_user, raw_goal_id)

        revisions = self._load_revisions(db, current_user.id, goal.id)
        active_rev = next((r for r in revisions if r.is_active), None)

        milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=[goal.id]
        )
        tasks = self.goal_repo.load_tasks_for_goals(db, user_id=current_user.id, goal_ids=[goal.id])

        ms_title_map = {m.id: m.title for m in milestones}
        task_title_map = {t.id: t.title for t in tasks}
        tasks_by_ms: dict[str, list[Task]] = {}
        active_tasks: list[TaskInlineRead] = []
        unassigned: list[TaskInlineRead] = []

        for task in tasks:
            if task.status == "archived":
                continue
            inline = hydrate_task_inline(
                task,
                goal_title=goal.title,
                milestone_title=ms_title_map.get(task.milestone_id) if task.milestone_id else None,
                depends_on_title=task_title_map.get(task.depends_on_task_id) if task.depends_on_task_id else None,
                today=today,
            )
            active_tasks.append(inline)
            if task.milestone_id and task.milestone_id in ms_title_map:
                tasks_by_ms.setdefault(task.milestone_id, []).append(task)
            else:
                unassigned.append(inline)

        milestone_reads: list[MilestoneRead] = []
        for ms in milestones:
            ms_tasks = tasks_by_ms.get(ms.id, [])
            completed_count = sum(1 for item in ms_tasks if item.status == "completed")
            total_count = len(ms_tasks)
            pct = round((completed_count / total_count) * 100) if total_count > 0 else 0
            base = MilestoneRead.model_validate(ms)
            milestone_reads.append(
                base.model_copy(
                    update={
                        "total_tasks": total_count,
                        "completed_tasks": completed_count,
                        "progress_percent": pct,
                    }
                )
            )

        incomplete = [t for t in active_tasks if t.status != "completed"]
        incomplete.sort(
            key=lambda item: (
                item.scheduled_date is None,
                item.scheduled_date or today,
                item.due_date is None,
                item.due_date or today,
            )
        )
        next_action = incomplete[0] if incomplete else None

        return GoalPlanRead(
            goal_id=goal.id,
            active_revision=PlanRevisionRead.model_validate(active_rev) if active_rev else None,
            revisions=[PlanRevisionRead.model_validate(r) for r in revisions],
            milestones=milestone_reads,
            tasks=active_tasks,
            unassigned_tasks=unassigned,
            next_action=next_action,
        )

    def generate_or_preview_plan(
        self,
        db: Session,
        current_user: AuthenticatedUser,
        raw_goal_id: str,
        payload: PlanGenerateRequest,
    ) -> PlanGenerateResponse:
        profile = self.profile_service.get_or_initialize_profile(db, current_user)
        today, _ = resolve_user_datetime(profile.timezone)
        goal = self._require_owned_goal(db, current_user, raw_goal_id)

        if goal.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Restore an archived goal before generating a plan.",
            )

        revisions = self._load_revisions(db, current_user.id, goal.id)
        existing_milestones = self.goal_repo.load_milestones_for_goals(
            db, user_id=current_user.id, goal_ids=[goal.id]
        )
        existing_tasks = self.goal_repo.load_tasks_for_goals(
            db, user_id=current_user.id, goal_ids=[goal.id]
        )
        other_tasks = self._load_other_active_tasks(db, current_user.id, goal.id)

        active_non_archived_tasks = [t for t in existing_tasks if t.status != "archived"]
        requires_confirmation = bool(revisions or active_non_archived_tasks)

        if not payload.preview_only and requires_confirmation and not payload.confirm_replace:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "CONFLICT_PLAN_EXISTS",
                    "message": "An active plan or tasks already exist. Confirm non-destructive regeneration to proceed.",
                },
            )

        cap_mode: CapacityMode = payload.capacity_mode_override or (
            "cross_goal" if profile.capacity_mode in ("cross_goal", "global") else "per_goal"
        )
        result = build_deterministic_plan(
            goal=goal,
            existing_milestones=existing_milestones,
            existing_tasks=existing_tasks,
            other_goal_tasks=other_tasks,
            today=today,
            capacity_mode=cap_mode,
            default_weekly_hours=profile.default_weekly_hours,
        )

        if payload.preview_only:
            return PlanGenerateResponse(
                goal_id=goal.id,
                preview_only=True,
                rule_pack_key=result.rule_pack_key,
                summary=result.summary,
                requires_confirmation=requires_confirmation,
                revision=None,
                conflicts=result.conflicts,
                diff=result.diff,
                weekly_breakdown=result.weekly_breakdown,
                milestones=result.milestone_previews,
                tasks=result.task_previews,
            )

        if result.has_blocking_conflicts and not payload.allow_conflicts:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "code": "PLAN_SCHEDULING_CONFLICT",
                    "message": "Deterministic planner detected scheduling conflicts. Review conflict details or allow unscheduled overflow.",
                    "conflicts": [c.model_dump(mode="json") for c in result.conflicts],
                },
            )

        # Persist non-destructive regeneration inside one RLS-scoped transaction
        set_rls_context(db, current_user.id)
        now = datetime.now(timezone.utc)
        next_version = (revisions[0].version + 1) if revisions else 1
        for prev in revisions:
            if prev.is_active:
                prev.is_active = False

        mode_label = "rule_engine"
        new_revision = PlanRevision(
            id=new_uuid(),
            goal_id=goal.id,
            user_id=current_user.id,
            version=next_version,
            mode=mode_label,
            is_active=True,
            weekly_hours_snapshot=goal.weekly_available_hours,
            target_date_snapshot=goal.target_date,
            rule_pack_key=result.rule_pack_key,
            summary=result.summary,
        )
        db.add(new_revision)
        db.flush()

        # Archive unfinished generated tasks & superseded empty generated milestones
        task_by_id = {t.id: t for t in existing_tasks}
        for tid in result.archive_task_ids:
            t_obj = task_by_id.get(tid)
            if t_obj is not None:
                t_obj.status = "archived"
                t_obj.archived_at = now

        ms_by_id = {m.id: m for m in existing_milestones}
        for mid in result.archive_milestone_ids:
            m_obj = ms_by_id.get(mid)
            if m_obj is not None:
                m_obj.is_archived = True
                m_obj.archived_at = now

        # Update preserved milestone sequences cleanly & insert newly created rule_engine milestones
        created_ms_by_title: dict[str, str] = {}
        for mp in result.milestone_previews:
            if mp.action == "preserve" and mp.id and mp.id in ms_by_id:
                ms_by_id[mp.id].sequence = mp.sequence
            elif mp.action == "create":
                ms_id = new_uuid()
                ms_obj = Milestone(
                    id=ms_id,
                    goal_id=goal.id,
                    user_id=current_user.id,
                    plan_revision_id=new_revision.id,
                    title=mp.title,
                    description=mp.description,
                    sequence=mp.sequence,
                    target_date=mp.target_date,
                    origin="rule_engine",
                    is_archived=False,
                )
                db.add(ms_obj)
                created_ms_by_title[mp.title] = ms_id
        db.flush()

        # Insert new rule_engine tasks in order so depends_on_task_id resolves cleanly
        created_task_by_title: dict[str, str] = {}
        for tp in result.task_previews:
            if tp.action not in ("create", "unscheduled"):
                continue
            dep_id = created_task_by_title.get(tp.depends_on_title) if tp.depends_on_title else None
            ms_id = created_ms_by_title.get(tp.milestone_title) if tp.milestone_title else None
            new_task_id = new_uuid()
            t_obj = Task(
                id=new_task_id,
                goal_id=goal.id,
                user_id=current_user.id,
                milestone_id=ms_id,
                depends_on_task_id=dep_id,
                title=tp.title,
                description=tp.description,
                priority=tp.priority,
                status="todo",
                scheduled_date=tp.scheduled_date,
                due_date=tp.due_date,
                estimated_minutes=tp.estimated_minutes,
                completion_criteria=tp.completion_criteria,
                origin="rule_engine",
            )
            db.add(t_obj)
            db.flush()
            created_task_by_title[tp.title] = new_task_id

        # Reconcile goal status against refreshed active task list
        all_goal_tasks = self.goal_repo.load_tasks_for_goals(db, user_id=current_user.id, goal_ids=[goal.id])
        goal.status = reconcile_goal_status(goal, all_goal_tasks)

        activity = ActivityRecord(
            user_id=current_user.id,
            event_type="plan_generated",
            entity_type="plan_revision",
            entity_id=new_revision.id,
            goal_id=goal.id,
            summary=f"Generated v{next_version} plan for {goal.title}",
            event_metadata={
                "version": next_version,
                "mode": mode_label,
                "rule_pack_key": result.rule_pack_key,
                "created_tasks": result.diff.created_tasks_count,
                "preserved_completed": result.diff.preserved_completed_count,
                "preserved_manual": result.diff.preserved_manual_count,
            },
        )
        db.add(activity)
        db.flush()
        db.refresh(new_revision)
        db.commit()

        return PlanGenerateResponse(
            goal_id=goal.id,
            preview_only=False,
            rule_pack_key=result.rule_pack_key,
            summary=result.summary,
            requires_confirmation=False,
            revision=PlanRevisionRead.model_validate(new_revision),
            conflicts=result.conflicts,
            diff=result.diff,
            weekly_breakdown=result.weekly_breakdown,
            milestones=result.milestone_previews,
            tasks=result.task_previews,
        )
