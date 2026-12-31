# ASCEND — Business Logic, Rules, and AI Status

---

## 1. Account & Security Rules

1. **Email Canonicalization:** Emails are stripped and lowercased on both signup and login (`schemas.py`). Uniqueness is enforced by DB unique index `ix_users_email` and handled as `409 Conflict` on signup.
2. **Password Policy (Signup):**
   - Length: 12 to 128 characters.
   - Must contain at least one lowercase ASCII (`a-z`), uppercase ASCII (`A-Z`), digit (`0-9`), and ASCII non-alphanumeric symbol (`character.isascii() and not character.isalnum()`).
   - Must match `confirm_password`.
   - Note: Frontend `passwordStrengthPattern` uses `[^A-Za-z0-9]` which accepts non-ASCII symbols too, whereas backend requires `character.isascii()`.
3. **Timing-Safe Login:** Always executes `verify_password` (using `dummy_password_hash` if user is missing) and returns identical `401` detail (`"Invalid email or password"`) to avoid account enumeration.
4. **Legacy Data Isolation:** Pre-authentication `goals` and `contributions` with `user_id IS NULL` are strictly excluded from all user queries (`Goal.user_id == user.id`), returning `404` if accessed by ID.

---

## 2. Goal Rules

1. **Duplicate Title Prevention:** On `POST /goals`, `func.lower(func.trim(Goal.title))` is checked against `payload.title.strip().lower()` within `user.id` scope; duplicates return `409 Conflict`. *(Note: `PATCH /goals/{id}` does not enforce this check.)*
2. **Goal Status Independence:** `Goal.status` (`not_started` | `in_progress` | `completed`) is **manually controlled** by the user and is never automatically transitioned when tasks are completed or plans are generated.
3. **Deadline Rules:** `GoalCreate` allows `deadline = null`, though the frontend form requires `deadline` (`min` = today, or existing past deadline when editing). Plan generation strictly requires `deadline >= today`.

---

## 3. Deterministic Action Plan Generation (`services/plan_generation.py`)

No external AI/LLM is called. Plans are built deterministically in two phases: **Drafting** (`build_fallback_draft`) and **Weekly Capacity Scheduling** (`schedule_draft`).

### 3.1 Phase 1: Intent Normalization & Domain Routing (`build_fallback_draft`)
1. `normalize_goal_intent(goal)`: Concatenates `title` + `description`, normalizes whitespace/casefold, and applies two hardcoded typo fixes: `\bbacka\s+nd\b` -> `back and` and `\bfrnot\b` -> `front`.
2. **Domain Matching (Priority Order):**
   - **Python:** `\bpython\b`
   - **JavaScript / Web:** `\b(java\s*script|javascript|js)\b|\bfront[\s-]?end\b|\bweb\s+development\b`
     - Sub-branch **Full-stack:** `\b(?:back and front end|front end and back end|full[\s-]?stack)\b`
   - **English:** `\benglish\b`
   - **AI Website:** `\b(?:ai|artificial intelligence)\s+agents?\b` AND `\bwebsite|web site|webpage|web page\b`
   - **Generic Fallback:** Parameterized 3-milestone template using `focus` (derived from `title` or `description`, stripped of trailing `.!?`, truncated to 100 chars).
3. **Skill Adaptation:** `is_beginner` checks if `goal.skill_level.casefold()` contains any of `"beginner"`, `"starting"`, `"just getting"`, `"new to"`, `"novice"`. Adjusts task wording/difficulty for Python, JS, and English templates.
4. **Learner Context Injection:** Every milestone description embeds `skill_level`, `learning_constraints` (up to 1700 chars), and selected tasks incorporate `learning_style` (up to 60 chars).
5. **Capacity-Based Task Sizing:**
   - Computes total `available_minutes` across all weeks from `today` to `goal.deadline`, subtracting minutes of preserved existing tasks per week.
   - `task_limit = min(6, max(2, available_minutes // 60))` — always selects between 2 and 6 tasks across the 3 template milestones.
   - If `task_limit == 2` and `available_minutes < 90`, each task's `estimated_minutes` is overridden to `30` (so 2 tasks fit in a 1-hour budget).

### 3.2 Phase 2: Weekly Capacity Scheduling (`schedule_draft`)
1. Computes `day_count = (deadline - start_date).days + 1` and `week_count = (day_count + 6) // 7`.
2. `weekly_capacity = weekly_available_hours * 60`.
3. Maps `existing_tasks` (those with non-null `scheduled_date` in `[start_date, deadline]` and non-null `estimated_minutes`) into `occupied_minutes[week_index]`.
4. Greedily places each draft task into the earliest week where `minutes_in_week + occupied_minutes[week_index] + task.estimated_minutes <= weekly_capacity`.
   - Raises `ValueError` (`422` at API) if a single task exceeds `weekly_capacity`, or if `week_index >= week_count` before all tasks are scheduled.
5. Assigns `task_date = min(week_start + timedelta(days=min(6, minutes_in_week // 60)), week_end)`.
6. Sets `task.deadline = goal.deadline` and `milestone.target_date = max(scheduled_date of tasks)`.

---

## 4. Plan Regeneration & Preservation Rules (`routes/goals.py`)

When `POST /goals/{goal_id}/plan` is called:
1. **Confirmation Guard:** Checks if goal has any tasks (`Task.id`), any milestones (`Milestone.id`), or `plan_generated_at IS NOT NULL`. If yes and `force == False`, returns `409 Conflict`.
2. **Preservation Identification:** Preserves all non-archived tasks that are **either** `completed == True`, `milestone_id IS NULL` (manual tasks), or linked to an already-archived milestone.
3. **Archival:** When `force == True`, soft-archives (`is_archived = True`) all active milestones and all **incomplete** non-archived tasks linked to those active milestones.
4. **Deduplication:** Normalizes titles (`" ".join(title.casefold().split())`) of preserved tasks; skips any generated task whose normalized title already exists among preserved tasks (or earlier in the same plan). Skips milestones with 0 remaining new tasks.
5. **Result:** Completed tasks from prior plans remain visible and unarchived under `unassigned_tasks` ("Other actions" in UI) because their parent milestone is now archived.

---

## 5. Progress Calculation Rules (`routes/progress.py`)

- Only tasks where `Task.is_archived == False` are counted.
- `completion_percentage = round(completed_tasks / total_tasks * 100) if total_tasks else 0`.
- Goal status counts (`completed_goals`, `in_progress_goals`, `pending_goals`) are tallied directly from `Goal.status`, independent of task completion percentages.

---

## 6. AI Integrations & Historical Artifacts

- **Current State (Verified):** **Zero active AI/LLM integrations.** `plan_generation.py` is 100% deterministic local Python code.
- **Leftover Artifacts:**
  1. `backend/.env.example` defines `LLM_API_KEY`, `LLM_BASE_URL` (`https://generativelanguage.googleapis.com/v1beta/openai/`), `LLM_MODEL` (`gemini-3.8-flash`), `LLM_TIMEOUT_SECONDS`, `LLM_CONNECT_TIMEOUT_SECONDS`. `backend/app/config.py` ignores them (`extra="ignore"`).
  2. `backend/requirements.txt` retains `httpx>=0.28,<1.0` (not imported anywhere in `backend/app/`).
  3. `Goal.plan_source` / `GoalPlanRead.source` still permits `"ai" | "fallback"`.
  4. `ActionPlanPage.jsx` still renders an `"AI-assisted plan"` branch and displays `"This plan was created with the built-in fallback planner because an AI provider was not available."` whenever `source === 'fallback'` (which is now 100% of generated plans).
