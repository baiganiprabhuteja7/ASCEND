"""Deterministic, non-AI rule-based planning engine and capacity scheduler."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from app.models.goal import Goal, Milestone
from app.models.task import Task
from app.schemas.planner import (
    CapacityMode,
    PlanConflictItem,
    PlanDiffSummary,
    PlannedMilestonePreview,
    PlannedTaskPreview,
    WeekCapacityBreakdown,
)
from app.services.progress_utils import current_week_bounds


@dataclass(frozen=True)
class TaskTemplate:
    milestone_index: int
    title: str
    description: str
    priority: str
    base_minutes: int
    completion_criteria: str
    depends_on_prev_in_milestone: bool = True


@dataclass(frozen=True)
class MilestoneTemplate:
    title: str
    description: str


@dataclass(frozen=True)
class RulePack:
    key: str
    label: str
    milestones: tuple[MilestoneTemplate, ...]
    tasks: tuple[TaskTemplate, ...]


RULE_PACKS: dict[str, RulePack] = {
    "coding_tech": RulePack(
        key="coding_tech",
        label="Engineering & Software Delivery",
        milestones=(
            MilestoneTemplate(
                "Architecture & Core Setup",
                "Define requirements, data structures, and working local environment.",
            ),
            MilestoneTemplate(
                "Core Implementation & Integration",
                "Build primary modules, business rules, and persistent API workflows.",
            ),
            MilestoneTemplate(
                "Testing, Hardening & Delivery",
                "Verify edge cases, write automated tests, and ship documented output.",
            ),
        ),
        tasks=(
            TaskTemplate(0, "Define scope, acceptance criteria & architecture", "Write a clear technical checklist and module boundaries.", "high", 45, "Written spec with concrete deliverables and constraints."),
            TaskTemplate(0, "Set up project structure & core dependencies", "Initialize repository layout, tooling, and smoke checks.", "high", 60, "Clean local build and baseline health check passing.", True),
            TaskTemplate(1, "Implement core data model & validation rules", "Create normalized schemas and input validation constraints.", "high", 90, "Data entities persist cleanly with validation checks.", True),
            TaskTemplate(1, "Build primary workflows & integration layer", "Implement core logic and wire end-to-end interfaces.", "high", 90, "Primary user flows execute end-to-end without errors.", True),
            TaskTemplate(2, "Write automated tests & edge-case checks", "Add unit and integration assertions covering failure modes.", "medium", 60, "All test suites pass with zero skipped assertions.", True),
            TaskTemplate(2, "Perform final review, polish & ship", "Audit usability, documentation, and production readiness.", "medium", 45, "Release checklist completed and documented.", True),
        ),
    ),
    "language_comm": RulePack(
        key="language_comm",
        label="Language & Communication Mastery",
        milestones=(
            MilestoneTemplate("Foundation & Core Vocabulary", "Establish daily rhythm, core grammar, and high-frequency patterns."),
            MilestoneTemplate("Active Comprehension & Speaking", "Practice structured listening, writing, and conversational output."),
            MilestoneTemplate("Real-World Fluency Checkpoints", "Deliver unscripted communication and review weak spots."),
        ),
        tasks=(
            TaskTemplate(0, "Audit baseline proficiency & build study deck", "Identify target vocabulary and grammar gaps.", "high", 45, "Curated core deck ready for spaced practice."),
            TaskTemplate(0, "Complete foundational grammar & sentence drills", "Practice core sentence structures with written examples.", "high", 50, "20+ accurate sentences written without reference.", True),
            TaskTemplate(1, "Listening comprehension & shadowing session", "Transcribe and shadow native-speed audio segments.", "medium", 45, "Completed comprehension notes and pronunciation drill.", True),
            TaskTemplate(1, "Structured writing & self-correction exercise", "Draft a short essay or dialogue and correct errors.", "medium", 60, "Reviewed 300-word piece with logged grammar fixes.", True),
            TaskTemplate(2, "Timed speaking or presentation simulation", "Record or deliver a structured 5-minute talk.", "high", 45, "Completed full timed run with self-evaluation notes.", True),
            TaskTemplate(2, "Comprehensive review & retention check", "Re-test weak vocabulary and grammar patterns.", "medium", 40, "Achieved >=85% recall on review set.", True),
        ),
    ),
    "design_creative": RulePack(
        key="design_creative",
        label="Design & Creative Craft",
        milestones=(
            MilestoneTemplate("Research & Visual Direction", "Gather references, constraints, and layout hierarchy."),
            MilestoneTemplate("Wireframes & Iterative Drafts", "Produce structured drafts and refine component consistency."),
            MilestoneTemplate("Critique, Polish & Showcase", "Finalize responsive details and publish case-study artifacts."),
        ),
        tasks=(
            TaskTemplate(0, "Define creative brief & reference board", "Clarify audience, visual principles, and constraints.", "high", 45, "Brief and curated reference notes finalized."),
            TaskTemplate(0, "Establish typography, spacing & color tokens", "Define reusable visual rules for contrast and hierarchy.", "high", 50, "Token palette verified for dark/light contrast.", True),
            TaskTemplate(1, "Create low-fidelity layout & flow wireframes", "Map primary screens and key user interactions.", "high", 75, "All core flows sketched and reviewed.", True),
            TaskTemplate(1, "Produce high-fidelity components & states", "Design empty, loading, error, and responsive states.", "medium", 90, "Complete component set covering desktop & mobile.", True),
            TaskTemplate(2, "Run usability & accessibility critique", "Check keyboard focus, contrast, and visual balance.", "medium", 45, "List of polish fixes resolved.", True),
            TaskTemplate(2, "Package final deliverable & summary", "Export clean assets and write concise rationale.", "low", 45, "Final deliverable ready for portfolio.", True),
        ),
    ),
    "career_leadership": RulePack(
        key="career_leadership",
        label="Career & Leadership Growth",
        milestones=(
            MilestoneTemplate("Target Positioning & Gap Audit", "Clarify target role/outcomes and benchmark current evidence."),
            MilestoneTemplate("Portfolio Proof & Skill Execution", "Build tangible proof points and practice core scenarios."),
            MilestoneTemplate("Outreach, Interviews & Review", "Execute real-world conversations and refine messaging."),
        ),
        tasks=(
            TaskTemplate(0, "Benchmark target role & identify skill gaps", "Map target expectations against current experience.", "high", 45, "Written gap matrix with top 3 priorities."),
            TaskTemplate(0, "Update resume, bio & impact stories", "Quantify achievements using concrete outcomes.", "high", 60, "Polished impact bullets and updated profile.", True),
            TaskTemplate(1, "Complete deep-dive case study or mock deliverable", "Produce a tangible artifact demonstrating capability.", "high", 90, "Reviewed artifact with measurable impact summary.", True),
            TaskTemplate(1, "Practice structured behavioral & scenario responses", "Prepare and rehearse 6 core STAR stories.", "medium", 60, "Timed rehearsals completed with notes.", True),
            TaskTemplate(2, "Execute targeted outreach & peer feedback", "Share work for critique or schedule informational chats.", "medium", 45, "Logged outreach actions and feedback takeaways.", True),
            TaskTemplate(2, "Retrospective & next-quarter roadmap calibration", "Assess outcomes and lock follow-up priorities.", "low", 30, "Written retrospective and updated next steps.", True),
        ),
    ),
    "health_habits": RulePack(
        key="health_habits",
        label="Health, Energy & Sustainable Habits",
        milestones=(
            MilestoneTemplate("Baseline Tracking & Trigger Setup", "Establish realistic schedule cues and baseline metrics."),
            MilestoneTemplate("Consistent Weekly Routine", "Execute repeatable sessions while protecting recovery."),
            MilestoneTemplate("Progression & Long-Term Consolidation", "Increase consistency and calibrate sustainable load."),
        ),
        tasks=(
            TaskTemplate(0, "Log baseline metrics & define daily cue", "Record starting baseline and friction-free schedule slot.", "high", 30, "Baseline recorded and environment prepared."),
            TaskTemplate(0, "Complete starter session & recovery check", "Run low-friction introductory session at steady pace.", "high", 40, "First session logged with energy/effort notes.", True),
            TaskTemplate(1, "Execute core weekly training/habit block", "Follow planned routine focusing on form and consistency.", "high", 50, "Target weekly blocks completed.", True),
            TaskTemplate(1, "Mid-cycle check-in & friction removal", "Adjust schedule cues or intensity based on adherence.", "medium", 30, "Adjusted routine documented for next week.", True),
            TaskTemplate(2, "Progressive overload or consistency milestone", "Advance duration or quality safely without burnout.", "medium", 50, "Milestone benchmark hit cleanly.", True),
            TaskTemplate(2, "Cycle review & next-phase plan", "Compare baseline vs current adherence and set next target.", "low", 30, "Comparison summary written.", True),
        ),
    ),
    "general_learning": RulePack(
        key="general_learning",
        label="Structured Skill & Goal Execution",
        milestones=(
            MilestoneTemplate("Foundations & Core Mental Models", "Grasp core concepts, vocabulary, and success criteria."),
            MilestoneTemplate("Applied Practice & Guided Build", "Translate theory into hands-on exercises and deliverables."),
            MilestoneTemplate("Synthesis, Verification & Completion", "Verify mastery against real criteria and document takeaways."),
        ),
        tasks=(
            TaskTemplate(0, "Map syllabus, resources & success criteria", "Select primary learning sources and cut scope noise.", "high", 45, "Focused resource list and milestone checklist ready."),
            TaskTemplate(0, "Study foundational concepts & summarize notes", "Capture core principles in your own words.", "high", 60, "Concise reference summary completed.", True),
            TaskTemplate(1, "Complete hands-on practice exercises", "Apply fundamentals to targeted problem sets.", "high", 75, "Exercises completed and mistakes reviewed.", True),
            TaskTemplate(1, "Build applied mini-project or real deliverable", "Combine concepts into a concrete end-to-end artifact.", "high", 90, "Working deliverable verified against criteria.", True),
            TaskTemplate(2, "Self-test edge cases & close knowledge gaps", "Review weak areas and re-test without notes.", "medium", 45, "All identified gaps resolved.", True),
            TaskTemplate(2, "Final synthesis & portfolio reflection", "Document key lessons and next-step applications.", "low", 30, "Final reflection saved.", True),
        ),
    ),
}


def select_rule_pack(goal: Goal) -> RulePack:
    """Select the deterministic rule pack matching goal category and keywords."""
    cat = (goal.category or "").strip().lower()
    text_blob = f"{goal.title} {goal.description}".lower()

    if "coding" in cat or "tech" in cat or any(
        kw in text_blob for kw in ("api", "python", "fastapi", "react", "sql", "code", "software", "app", "backend", "frontend", "system")
    ):
        return RULE_PACKS["coding_tech"]
    if "language" in cat or "comm" in cat or any(
        kw in text_blob for kw in ("spanish", "japanese", "french", "english", "speaking", "writing", "vocabulary", "language")
    ):
        return RULE_PACKS["language_comm"]
    if "design" in cat or "creative" in cat or any(
        kw in text_blob for kw in ("ui", "ux", "figma", "design", "portfolio", "illustration", "typography")
    ):
        return RULE_PACKS["design_creative"]
    if "career" in cat or "leader" in cat or any(
        kw in text_blob for kw in ("interview", "resume", "promotion", "leadership", "career", "job")
    ):
        return RULE_PACKS["career_leadership"]
    if "health" in cat or "habit" in cat or any(
        kw in text_blob for kw in ("fitness", "run", "sleep", "habit", "workout", "meditation", "health")
    ):
        return RULE_PACKS["health_habits"]
    return RULE_PACKS["general_learning"]


def _adjust_minutes(base_minutes: int, skill_level: str, learning_style: str, constraints: str) -> int:
    """Scale task duration deterministically by skill level, style, and constraints."""
    minutes = base_minutes
    lvl = skill_level.strip().lower()
    if lvl == "beginner":
        minutes = int(round(minutes * 0.85))
    elif lvl == "advanced":
        minutes = int(round(minutes * 1.15))

    style = learning_style.strip().lower()
    if style == "hands_on" and base_minutes >= 60:
        minutes += 10
    elif style == "reading" and base_minutes <= 50:
        minutes += 10

    c_lower = constraints.lower()
    if any(tok in c_lower for tok in ("short", "30 min", "30m", "micro", "busy")):
        minutes = min(minutes, 45)
    elif "weeknight" in c_lower:
        minutes = min(minutes, 60)

    # Round to nearest 5 minutes and clamp to DB bounds (15..240)
    rounded = max(15, min(240, int(round(minutes / 5.0) * 5)))
    return rounded


def _adapt_title(base_title: str, goal: Goal) -> str:
    """Attach concise goal context to generic template titles when helpful."""
    short_goal = goal.title.strip()
    if len(short_goal) > 40:
        short_goal = short_goal[:37].rstrip() + "..."
    return f"{base_title} ({short_goal})"


@dataclass
class EnginePlanResult:
    rule_pack_key: str
    summary: str
    conflicts: list[PlanConflictItem]
    diff: PlanDiffSummary
    weekly_breakdown: list[WeekCapacityBreakdown]
    milestone_previews: list[PlannedMilestonePreview]
    task_previews: list[PlannedTaskPreview]
    preserved_task_ids: list[str]
    archive_task_ids: list[str]
    archive_milestone_ids: list[str]
    has_blocking_conflicts: bool


def build_deterministic_plan(
    *,
    goal: Goal,
    existing_milestones: list[Milestone],
    existing_tasks: list[Task],
    other_goal_tasks: list[Task],
    today: date,
    capacity_mode: CapacityMode,
    default_weekly_hours: int,
) -> EnginePlanResult:
    """Generate a deterministic, non-destructive, capacity-aware plan for a goal."""
    pack = select_rule_pack(goal)
    conflicts: list[PlanConflictItem] = []

    if capacity_mode == "cross_goal":
        weekly_budget_minutes = max(1, default_weekly_hours) * 60
    else:
        weekly_budget_minutes = max(1, goal.weekly_available_hours) * 60

    if goal.target_date is not None and goal.target_date < today:
        conflicts.append(
            PlanConflictItem(
                code="PAST_DEADLINE",
                severity="error",
                message=(
                    f"Goal target deadline ({goal.target_date.isoformat()}) is in the past "
                    f"relative to your current date ({today.isoformat()})."
                ),
            )
        )

    # 1. Separate preserved vs archivable existing tasks & milestones
    preserved_tasks: list[Task] = []
    archive_tasks: list[Task] = []
    preserved_completed_count = 0
    preserved_manual_count = 0

    for task in existing_tasks:
        if task.status == "archived":
            continue
        if task.status == "completed" or task.origin == "manual":
            preserved_tasks.append(task)
            if task.status == "completed":
                preserved_completed_count += 1
            else:
                preserved_manual_count += 1
        else:
            archive_tasks.append(task)

    preserved_milestone_ids_with_tasks = {t.milestone_id for t in preserved_tasks if t.milestone_id}
    preserved_milestones: list[Milestone] = []
    archive_milestones: list[Milestone] = []
    for ms in existing_milestones:
        if ms.is_archived:
            continue
        if ms.origin == "manual" or ms.id in preserved_milestone_ids_with_tasks:
            preserved_milestones.append(ms)
        else:
            archive_milestones.append(ms)

    # Deduplication set against preserved tasks (case-insensitive normalized title)
    preserved_title_keys = {t.title.strip().lower() for t in preserved_tasks}

    # 2. Build milestone previews (manual preserved first, then rule_engine milestones)
    milestone_previews: list[PlannedMilestonePreview] = []
    next_seq = 1
    for ms in sorted(preserved_milestones, key=lambda m: (m.sequence, m.created_at)):
        milestone_previews.append(
            PlannedMilestonePreview(
                id=ms.id,
                title=ms.title,
                description=ms.description,
                sequence=next_seq,
                target_date=ms.target_date,
                origin=ms.origin,  # type: ignore[arg-type]
                action="preserve",
            )
        )
        next_seq += 1

    # Compute evenly spaced target dates for new generated milestones if goal has target_date
    total_days = (
        max(3, (goal.target_date - today).days)
        if goal.target_date is not None and goal.target_date >= today
        else 21
    )
    gen_milestone_titles: list[str] = []
    for idx, mt in enumerate(pack.milestones):
        ms_target: date | None = None
        if goal.target_date is not None and goal.target_date >= today:
            fraction = (idx + 1) / len(pack.milestones)
            ms_target = today + timedelta(days=max(1, int(round(total_days * fraction))))
            if ms_target > goal.target_date:
                ms_target = goal.target_date
        milestone_previews.append(
            PlannedMilestonePreview(
                id=None,
                title=mt.title,
                description=mt.description,
                sequence=next_seq,
                target_date=ms_target,
                origin="rule_engine",
                action="create",
            )
        )
        gen_milestone_titles.append(mt.title)
        next_seq += 1

    # 3. Track existing preserved + cross-goal load per ISO week (Monday-start)
    week_start_0, _ = current_week_bounds(today)
    horizon_end = (
        goal.target_date
        if goal.target_date is not None and goal.target_date >= today
        else week_start_0 + timedelta(days=55)
    )
    # Build week buckets covering at least through horizon_end (up to 16 weeks)
    week_starts: list[date] = []
    cursor_week = week_start_0
    while cursor_week <= horizon_end and len(week_starts) < 16:
        week_starts.append(cursor_week)
        cursor_week += timedelta(days=7)
    if not week_starts:
        week_starts = [week_start_0]

    preserved_load_by_week: dict[date, int] = {ws: 0 for ws in week_starts}
    newly_allocated_by_week: dict[date, int] = {ws: 0 for ws in week_starts}

    def _add_existing_load(tasks_pool: list[Task]) -> None:
        for item in tasks_pool:
            if item.status in ("completed", "archived") or item.scheduled_date is None:
                continue
            item_ws, _ = current_week_bounds(item.scheduled_date)
            if item_ws in preserved_load_by_week:
                preserved_load_by_week[item_ws] += item.estimated_minutes or 30

    _add_existing_load(preserved_tasks)
    if capacity_mode == "cross_goal":
        _add_existing_load(other_goal_tasks)

    # Check if any existing week is already overloaded
    for ws, used in preserved_load_by_week.items():
        if used > weekly_budget_minutes:
            conflicts.append(
                PlanConflictItem(
                    code="OVERLOADED_WEEK",
                    severity="warning",
                    week_start=ws,
                    message=(
                        f"Week of {ws.isoformat()} already has {used}m scheduled against a "
                        f"{weekly_budget_minutes}m weekly budget."
                    ),
                )
            )

    # 4. Decompose rule-pack tasks, deduplicate, and schedule into available capacity
    task_previews: list[PlannedTaskPreview] = []
    for pt in preserved_tasks:
        task_previews.append(
            PlannedTaskPreview(
                id=pt.id,
                milestone_title=None,
                title=pt.title,
                description=pt.description,
                priority=pt.priority,  # type: ignore[arg-type]
                estimated_minutes=pt.estimated_minutes or 30,
                scheduled_date=pt.scheduled_date,
                due_date=pt.due_date,
                completion_criteria=pt.completion_criteria or "",
                depends_on_title=None,
                origin=pt.origin,  # type: ignore[arg-type]
                action="preserve",
                reason="Preserved existing completed or manual task.",
            )
        )

    for at in archive_tasks:
        task_previews.append(
            PlannedTaskPreview(
                id=at.id,
                milestone_title=None,
                title=at.title,
                description=at.description,
                priority=at.priority,  # type: ignore[arg-type]
                estimated_minutes=at.estimated_minutes or 30,
                scheduled_date=at.scheduled_date,
                due_date=at.due_date,
                completion_criteria=at.completion_criteria or "",
                depends_on_title=None,
                origin="rule_engine",
                action="archive",
                reason="Superseded unfinished rule-engine task archived during regeneration.",
            )
        )

    last_task_title_by_ms: dict[int, str] = {}
    last_task_date_by_ms: dict[int, date] = {}
    created_count = 0
    unscheduled_count = 0

    for tmpl in pack.tasks:
        adapted_title = _adapt_title(tmpl.title, goal)
        if adapted_title.strip().lower() in preserved_title_keys or tmpl.title.strip().lower() in preserved_title_keys:
            continue

        est_mins = _adjust_minutes(
            tmpl.base_minutes,
            goal.skill_level,
            goal.learning_preferences,
            goal.learning_constraints,
        )
        ms_title = gen_milestone_titles[tmpl.milestone_index]
        dep_title = last_task_title_by_ms.get(tmpl.milestone_index) if tmpl.depends_on_prev_in_milestone else None
        min_sched_date = today
        if dep_title and tmpl.milestone_index in last_task_date_by_ms:
            min_sched_date = max(today, last_task_date_by_ms[tmpl.milestone_index])

        if est_mins > weekly_budget_minutes:
            conflicts.append(
                PlanConflictItem(
                    code="TASK_EXCEEDS_WEEKLY_CAPACITY",
                    severity="error",
                    task_title=adapted_title,
                    message=(
                        f"Task '{adapted_title}' requires {est_mins}m, exceeding your weekly budget "
                        f"of {weekly_budget_minutes}m."
                    ),
                )
            )
            task_previews.append(
                PlannedTaskPreview(
                    id=None,
                    milestone_title=ms_title,
                    title=adapted_title,
                    description=tmpl.description,
                    priority=tmpl.priority,  # type: ignore[arg-type]
                    estimated_minutes=est_mins,
                    scheduled_date=None,
                    due_date=goal.target_date,
                    completion_criteria=tmpl.completion_criteria,
                    depends_on_title=dep_title,
                    origin="rule_engine",
                    action="unscheduled",
                    reason=f"Unscheduled: estimated {est_mins}m exceeds weekly budget ({weekly_budget_minutes}m).",
                )
            )
            unscheduled_count += 1
            last_task_title_by_ms[tmpl.milestone_index] = adapted_title
            continue

        # Find earliest week slot >= min_sched_date with remaining capacity
        chosen_date: date | None = None
        for ws in week_starts:
            week_end = ws + timedelta(days=6)
            if week_end < min_sched_date:
                continue
            used = preserved_load_by_week[ws] + newly_allocated_by_week[ws]
            if used + est_mins <= weekly_budget_minutes:
                candidate_day = max(ws, min_sched_date)
                if goal.target_date is not None and candidate_day > goal.target_date:
                    continue
                chosen_date = candidate_day
                newly_allocated_by_week[ws] += est_mins
                break

        if chosen_date is None:
            unscheduled_count += 1
            task_previews.append(
                PlannedTaskPreview(
                    id=None,
                    milestone_title=ms_title,
                    title=adapted_title,
                    description=tmpl.description,
                    priority=tmpl.priority,  # type: ignore[arg-type]
                    estimated_minutes=est_mins,
                    scheduled_date=None,
                    due_date=goal.target_date,
                    completion_criteria=tmpl.completion_criteria,
                    depends_on_title=dep_title,
                    origin="rule_engine",
                    action="unscheduled",
                    reason=(
                        "Unscheduled: remaining weekly capacity before target deadline is full; "
                        "extend target date or increase weekly available hours."
                    ),
                )
            )
            last_task_title_by_ms[tmpl.milestone_index] = adapted_title
        else:
            created_count += 1
            due = min(chosen_date + timedelta(days=2), goal.target_date) if goal.target_date else chosen_date + timedelta(days=2)
            reason = (
                f"Scheduled in week of {current_week_bounds(chosen_date)[0].isoformat()} "
                f"({est_mins}m fits remaining weekly capacity)"
            )
            if dep_title:
                reason += f" after prerequisite '{dep_title}'"
            task_previews.append(
                PlannedTaskPreview(
                    id=None,
                    milestone_title=ms_title,
                    title=adapted_title,
                    description=tmpl.description,
                    priority=tmpl.priority,  # type: ignore[arg-type]
                    estimated_minutes=est_mins,
                    scheduled_date=chosen_date,
                    due_date=due,
                    completion_criteria=tmpl.completion_criteria,
                    depends_on_title=dep_title,
                    origin="rule_engine",
                    action="create",
                    reason=reason,
                )
            )
            last_task_title_by_ms[tmpl.milestone_index] = adapted_title
            last_task_date_by_ms[tmpl.milestone_index] = chosen_date

    if unscheduled_count > 0:
        conflicts.append(
            PlanConflictItem(
                code="INSUFFICIENT_CAPACITY_BEFORE_DEADLINE",
                severity="error",
                message=(
                    f"{unscheduled_count} task(s) could not fit inside your weekly capacity "
                    f"before the target deadline without overloading your schedule."
                ),
            )
        )

    weekly_breakdown: list[WeekCapacityBreakdown] = []
    for ws in week_starts:
        p_mins = preserved_load_by_week[ws]
        n_mins = newly_allocated_by_week[ws]
        total_used = p_mins + n_mins
        weekly_breakdown.append(
            WeekCapacityBreakdown(
                week_start=ws,
                week_end=ws + timedelta(days=6),
                available_minutes=weekly_budget_minutes,
                preserved_minutes=p_mins,
                newly_allocated_minutes=n_mins,
                remaining_minutes=max(0, weekly_budget_minutes - total_used),
                is_overloaded=total_used > weekly_budget_minutes,
            )
        )

    has_blocking = any(c.severity == "error" for c in conflicts)
    diff = PlanDiffSummary(
        preserved_completed_count=preserved_completed_count,
        preserved_manual_count=preserved_manual_count,
        archived_generated_count=len(archive_tasks),
        created_tasks_count=created_count,
        unscheduled_tasks_count=unscheduled_count,
    )
    summary = (
        f"Rule pack '{pack.label}': {created_count} scheduled, {unscheduled_count} unscheduled, "
        f"{preserved_completed_count + preserved_manual_count} preserved, {len(archive_tasks)} superseded."
    )

    return EnginePlanResult(
        rule_pack_key=pack.key,
        summary=summary,
        conflicts=conflicts,
        diff=diff,
        weekly_breakdown=weekly_breakdown,
        milestone_previews=milestone_previews,
        task_previews=task_previews,
        preserved_task_ids=[t.id for t in preserved_tasks],
        archive_task_ids=[t.id for t in archive_tasks],
        archive_milestone_ids=[m.id for m in archive_milestones],
        has_blocking_conflicts=has_blocking,
    )
