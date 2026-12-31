# ASCEND — Complete Application Functionality

> **Verification Legend:**
> - **[VERIFIED]**: Directly observed in running/source code.
> - **[PARTIAL]**: Backend or frontend exists, but the other side is incomplete or disconnected.
> - **[LEGACY / REMOVED]**: Artifacts remain in config, UI copy, or schemas from prior iterations.

---

## 1. Feature Inventory Matrix

| Feature Area | Backend Status | Frontend Status | Overall Status |
| --- | --- | --- | --- |
| Public Landing Page | N/A | Implemented (`LandingPage.jsx`) | **[VERIFIED]** |
| User Signup & Login | Implemented (`routes/auth.py`) | Implemented (`AuthPage.jsx`) | **[VERIFIED]** |
| Cookie Session Persistence & Logout | Implemented (`auth.py`) | Implemented (`App.jsx`, `AppShell.jsx`) | **[VERIFIED]** |
| Goal CRUD + Status Tracking | Implemented (`routes/goals.py`) | Implemented (`GoalsPage.jsx`) | **[VERIFIED]** |
| Duplicate Goal Title Guard | Implemented (`routes/goals.py`) | Handled via API error banner | **[VERIFIED]** |
| Deterministic Action Plan Generation | Implemented (`plan_generation.py`) | Implemented (`ActionPlanPage.jsx`) | **[VERIFIED]** |
| Plan Regeneration & Task Archival | Implemented (`routes/goals.py`) | Implemented (`window.confirm` + `force: true`) | **[VERIFIED]** |
| AI / LLM Plan Generation | Removed (`config.py` ignores LLM vars) | Stale UI badge & fallback notice remain | **[LEGACY / REMOVED]** |
| Task CRUD & Completion Toggle | Implemented (`routes/tasks.py`) | Implemented (`TaskRow.jsx`, `ActionPlanPage.jsx`, `DashboardPage.jsx`) | **[VERIFIED]** |
| Progress Analytics & Breakdown | Implemented (`routes/progress.py`) | Implemented (`DashboardPage.jsx`, `ProgressPage.jsx`) | **[VERIFIED]** |
| Contributions Creation & Listing | Implemented (`routes/contributions.py`) | Implemented (`ContributionsPage.jsx`) | **[VERIFIED]** |
| Contributions Description & Deletion | Implemented (`ContributionCreate`, `DELETE`) | Not exposed in UI or `api.js` | **[PARTIAL]** |
| Community Challenges (Demo) | Implemented (`GET /challenges*`) | Hardcoded locally; ephemeral `useState` | **[PARTIAL]** |
| Multi-user / Social / Admin Roles | Not implemented | Not implemented | **Absent** |

---

## 2. Detailed Feature Breakdown

### 2.1 Authentication & Account Workspace
- **Signup (`POST /auth/signup`, `/signup`):**
  - Collects `full_name`, `email`, `password`, `confirm_password`.
  - Normalizes email (trim + lowercase) and validates password strength (12–128 chars, uppercase, lowercase, digit, ASCII symbol).
  - Hashes password with Argon2 (`pwdlib`), creates user, creates server-side session token, and sets `HttpOnly` cookie `ascend_session`.
- **Login (`POST /auth/login`, `/login`):**
  - Verifies email + password against Argon2 hash (uses a precomputed `dummy_password_hash` when user does not exist to prevent timing enumeration).
  - Returns generic `"Invalid email or password"` on failure.
- **Session Bootstrap (`GET /auth/me`):**
  - Called on initial app mount in `App.jsx` with `credentials: 'include'`.
  - Lazily deletes expired sessions from `user_sessions` and returns `401`.
- **Logout (`POST /auth/logout`):**
  - Deletes session row matching cookie SHA-256 digest and clears `ascend_session` cookie.

### 2.2 Goal Management (`/goals`, `/goals*`)
- **Fields:** `title` (3–120 chars), `description` (optional, max 2000), `status` (`not_started` | `in_progress` | `completed`), `deadline` (date; required in UI form, nullable in API schema), `skill_level` (4 UI presets, max 40 chars in API), `weekly_available_hours` (1–168), `learning_style` (optional preset/120 chars), `learning_constraints` (optional, max 2000).
- **Capabilities:**
  - Create goal (automatically opens form if user has 0 goals; shows green confirmation CTA banner to jump to `/action-plan`).
  - List all user-owned goals ordered by `created_at DESC`, paired with per-goal task completion percentage (`ProgressRing`).
  - Inline status selector directly on each goal card (`PATCH /goals/{id}`).
  - Edit all goal fields via reused goal form panel.
  - Delete goal with `window.confirm` (cascades to milestones and tasks in DB).

### 2.3 Action Plan Generation & Execution (`/action-plan`, `/goals/{goal_id}/plan`)
- **Initial Generation (`POST /goals/{id}/plan`, `force: false`):**
  - Generates 1–3 ordered milestones and 2–6 tasks using `build_fallback_draft` + `schedule_draft`.
  - Schedules each task onto a `scheduled_date` between today and `goal.deadline`, respecting `weekly_available_hours * 60` minutes per week.
  - Attaches `estimated_minutes` and `completion_criteria` ("Done when: ...") to every generated task.
  - Persists `Milestone` and `Task` rows and stamps `Goal.plan_source = "fallback"` and `Goal.plan_generated_at`.
- **Plan Reading (`GET /goals/{id}/plan`):**
  - Returns active (non-archived) milestones with their active tasks, `unassigned_tasks` (manually added tasks or completed tasks whose generated milestone was archived), and `next_action` (earliest uncompleted active task ordered by `scheduled_date`, `created_at`).
- **Plan Regeneration (`POST /goals/{id}/plan`, `force: true`):**
  - Triggered after user confirmation if any tasks, milestones, or `plan_generated_at` exist.
  - Archives unfinished milestone-linked tasks (`is_archived = True`) and active milestones (`is_archived = True`).
  - Preserves completed tasks and manual tasks (`milestone_id IS NULL`), surfacing them under `"Other actions"` (`unassigned_tasks`).
  - Dedupes generated task titles against preserved tasks and factors preserved tasks' time estimates into weekly capacity scheduling.

### 2.4 Task Management (`/tasks`, `TaskRow.jsx`)
- **Toggle completion:** Checkbox in `DashboardPage` ("Next actions", top 4 incomplete tasks) and `ActionPlanPage`.
- **Add manual task:** Inline per-goal form on `ActionPlanPage` accepting `title` (required), `milestone` (optional free-text label, NOT linked to `milestone_id`), and `deadline` (optional).
- **Edit task:** Inline edit mode in `TaskRow.jsx` allowing updates to `title` and a single date field that writes BOTH `deadline` and `scheduled_date`.
- **Delete task:** Confirmation prompt + `DELETE /tasks/{id}`.

### 2.5 Progress Analytics (`/progress`, `/dashboard`, `GET /progress`)
- **Global Metrics:** `total_goals`, `completed_goals`, `in_progress_goals`, `pending_goals` (`not_started`), `total_tasks` (active only), `completed_tasks`, `pending_tasks`, overall `completion_percentage`.
- **Per-Goal Breakdown:** `goal_id`, `title`, `status`, `total_tasks`, `completed_tasks`, `completion_percentage` rendered as horizontal progress bars and status badges on `ProgressPage.jsx`.

### 2.6 Contributions (`/contributions`, `/contributions*`)
- **Verified Frontend + Backend:** Form to log `title`, `contribution_type` (5 preset dropdown options), and optional `evidence_url` (validated as `HttpUrl` by Pydantic); displays private list of saved contributions ordered by `created_at DESC` with external `"View evidence"` link.
- **Backend-Only (Unwired in UI):** `description` field on `ContributionCreate`/`ContributionRead`, `GET /contributions/{id}`, and `DELETE /contributions/{id}`.

### 2.7 Community Challenges (`/challenges`, `/challenges*`)
- **Backend (`routes/challenges.py`):** Serves 3 static `DEMO_CHALLENGES` with `demo: true` without authentication.
- **Frontend (`ChallengesPage.jsx`):** Renders 3 hardcoded challenge cards locally (ignoring backend API) with a `DEMO CONTENT` banner. Clicking `"Explore this challenge"` toggles `"Added to your list"` in local React state (`useState([])`) only—not persisted anywhere.
