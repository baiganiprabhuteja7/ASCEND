# ASCEND 2.0 — Feature Specifications

> **Status:** Draft v1.0 — Pending User Approval
> **Rule:** Every feature specifies purpose, functional behavior, validation/business rules, and testable acceptance criteria. No placeholder features.

---

## Module A: Authentication & Onboarding
- **A1. Registration & Email Verification:** Users register with `full_name` (2–120 trimmed chars), `email`, and strong `password` (>=12 chars, upper, lower, digit, symbol). Supabase Auth sends verification email; profile row is initialized on signup/first verified session.
- **A2. Login & Session Management:** Email + password login via Supabase Auth. HttpOnly cookie-backed session handling via Next.js SSR (`@supabase/ssr`), automatic token refresh, and explicit Logout revoking session and clearing cookies.
- **A3. Forgot & Reset Password:** Email recovery flow generating a time-limited reset link redirecting to `/reset-password` to set a new password.
- **A4. Onboarding Flow (`/onboarding`):** First-time authenticated users without completed onboarding set default `weekly_available_hours` (1–168), `default_skill_level`, `preferred_learning_style`, `timezone`, and theme preference (`dark` | `light`), then land on `/dashboard`.

## Module B: Dashboard (`/dashboard`)
- **B1. Personalized Welcome & Quick Actions:** Displays user's display name, current date in user timezone, and one-click actions (`New Goal`, `Quick Add Task`, `Open Weekly Planner`, `Write Reflection`).
- **B2. Today's Tasks & Overdue Attention:** Lists tasks where `scheduled_date == today` plus a collapsible overdue count (`due_date < today` or `scheduled_date < today` and incomplete) with inline completion toggle and quick reschedule (`Move to today` / pick date).
- **B3. Active Goals & Completion Overview:** Top active goals (`status = in_progress` or `not_started`) with real task completion %, priority badge, deadline, and direct link to `/goals/[goalId]`.
- **B4. Weekly Objectives & Time Allocation:** Shows current week's scheduled minutes vs `weekly_available_hours * 60` across all active goals, highlighting over-allocation warnings.
- **B5. Upcoming Deadlines & Recent Activity:** Next 7–14 days of task/goal deadlines and latest entries from `activity_records` (strictly persisted events).

## Module C: Goal Management (`/goals`, `/goals/[goalId]`)
- **C1. Goal CRUD & Archival:** Create, edit, archive/unarchive, and delete goals. Fields: `title` (3–120 trimmed chars, unique active title per user case-insensitively), `description`, `category` (e.g., `Coding & Tech`, `Language & Communication`, `Design & Creative`, `Career & Leadership`, `Community & Impact`, `Health & Habits`, `Other`), `priority` (`low` | `medium` | `high` | `critical`), `skill_level`, `target_date` (deadline), `weekly_available_hours` (1–168), `learning_preferences`, `learning_constraints`, `status` (`not_started` | `in_progress` | `completed` | `archived`).
- **C2. Search & Filtering:** Filter by `status`, `category`, `priority`, and text search across title/description; sort by priority, deadline, or updated date.
- **C3. Dedicated Goal Detail Workspace (`/goals/[goalId]`):** Tabbed/structured workspace showing Goal Summary & Health, Action Plan & Milestones, Task List, Linked Skills, Linked Contributions, and Linked Journal Entries.

## Module D: Deterministic Action Planning & Roadmaps (Python Engine)
- **D1. Rule-Based Roadmap Generation (`POST /goals/{goalId}/plan/generate`):**
  - **100% deterministic Python rules** (zero AI).
  - Evaluates goal `category`, normalized keywords in `title`/`description`, `skill_level`, `learning_preferences`, `learning_constraints`, `weekly_available_hours`, and `target_date`.
  - Produces structured, ordered `Milestones` (1..N) and decomposed `Tasks` with `estimated_minutes` (15–240), `completion_criteria`, `priority`, `depends_on_task_id` (optional DAG/sequence), and `scheduled_date`.
- **D2. Manual Roadmap Creation & Editing:** Users can manually create, reorder, edit, or archive milestones without running the generator, and mix manual milestones/tasks with generated ones.
- **D3. Capacity-Aware Scheduling & Conflict Detection:**
  - Respects `weekly_available_hours * 60` per ISO week, accounting for existing scheduled tasks (both on the current goal and optionally across all active goals—configurable in settings/planner).
  - Detects and reports explicit scheduling conflicts: deadline in past, single task > weekly capacity, insufficient total capacity before deadline, or dependency ordering violation (`task.scheduled_date < dependency.scheduled_date`).
- **D4. Non-Destructive Plan Regeneration:**
  - Creates a new `plan_revision` record (`version = previous + 1`).
  - Requires explicit confirmation (`confirm_replace: true`) if active plan/tasks exist.
  - **Preserves** all completed tasks and all manually created tasks (`origin = 'manual'`).
  - Archives only unfinished generated tasks (`origin = 'rule_engine'`, `status != 'completed'`) and superseded empty generated milestones.
  - Deduplicates regenerated tasks against preserved tasks and re-schedules around preserved time slots.

## Module E: Task Management (`/tasks`)
- **E1. Full Task Lifecycle:** Create, edit, complete (optionally capturing `actual_minutes`), reschedule, archive, and delete tasks.
- **E2. Rich Task Attributes:** `goal_id`, optional `milestone_id`, `title` (3–160 trimmed chars), `description`, `priority` (`low` | `medium` | `high`), `status` (`todo` | `in_progress` | `completed` | `archived`), `scheduled_date`, `due_date`, `estimated_minutes`, `actual_minutes`, `completion_criteria`, `depends_on_task_id`, `origin` (`manual` | `rule_engine`).
- **E3. Views & Filters:** Daily view, Weekly view, Overdue queue, All/Backlog view; filter by goal, priority, status, origin, and search text.

## Module F: Calendar & Weekly Planner (`/planner`)
- **F1. Multi-Scale Calendar:** Daily Agenda, Weekly Grid (Mon–Sun), and Monthly Overview.
- **F2. Capacity vs Allocated Visualization:** Weekly bar/gauge comparing total `estimated_minutes` of scheduled tasks against user's weekly capacity budget, plus day-level load indicators.
- **F3. Overdue & Rescheduling Workflow:** Dedicated overdue drawer/panel allowing one-click `"Move to Today"`, `"Move to Next Available Slot"` (deterministic slot finder), or date picker reschedule with instant conflict check.

## Module G: Progress & Analytics (`/progress`)
- **G1. Real Database-Derived Metrics:**
  - Overall goal counts by status, milestone completion rate, task completion rate, weekly completed task count, total estimated vs actual minutes logged.
  - Per-goal breakdown with milestone progress bars and schedule health (`on_track`, `at_risk`, `overdue`, `no_deadline`).
  - Historical weekly completion & effort trends computed from persisted task completion timestamps and `activity_records` (using Python/Pandas/NumPy only if multi-series statistical aggregation/bucketing justifies it).

## Module H: Curated Challenges (`/challenges`)
- **H1. Persistent Challenge Catalog:** Seeded curated challenges across `learn`, `make`, and `connect` categories, each with structured steps/checklist, duration label, difficulty, and reflection prompt.
- **H2. Participation & History:** Join challenge (`challenge_participants`), toggle step completion, mark challenge completed/abandoned, view active vs completed history, and optionally link/promote a challenge to a personal `Goal`.

## Module I: Skills & Impact Portfolio (`/portfolio`)
- **I1. Skills Tracker:** Manage personal `skills` (`name`, `category`, `proficiency_level`) and link them to goals (`goal_skills`). Automatically surfaces skills tied to completed goals/projects.
- **I2. Contributions & Achievements CRUD:** Full create, read, update, delete for private `contributions` (`title`, `description`, `category`, `impact_summary`, `evidence_url`, `occurred_on`, optional `goal_id` & `skill_id`), plus completed goals/projects showcase in a unified private Impact Portfolio.

## Module J: Growth Journal (`/journal`)
- **J1. Reflection Entries:** Create, edit, delete daily/weekly reflections (`entry_type`: `daily` | `weekly` | `milestone` | `lesson`, `title`, `content`, `challenges_faced`, `lessons_learned`, `wins`, `entry_date`, optional `goal_id`).
- **J2. Journal History:** Chronological timeline filterable by `entry_type`, `goal_id`, and keyword search.

## Module K: Account Settings (`/settings`)
- **K1. Profile & Preferences:** Edit `full_name`, `timezone`, `theme` (`dark` | `light`), `default_weekly_hours`, `default_skill_level`, `preferred_learning_style`, `default_constraints`, and cross-goal capacity conflict mode.
- **K2. Security & Privacy:** Change password (via Supabase Auth), view active account privacy summary, export personal data (JSON export — *proposed*), and permanent account deletion (with confirmation + cascading user data removal).
