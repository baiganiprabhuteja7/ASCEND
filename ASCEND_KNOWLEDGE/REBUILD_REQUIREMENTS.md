# ASCEND — Bugs, Architectural Limitations, and Rebuild Requirements

---

## 1. Verified Bugs & Codebase Defects

### Frontend Bugs
1. **`Brand` Logo Navigation Bug on Public/Auth Routes (`frontend/src/components/Brand.jsx`):**
   - `Brand` hardcodes `href="/dashboard"` and `onNavigate?.('/dashboard')`.
   - When an unauthenticated visitor clicks the ASCEND logo on `/`, `/login`, or `/signup`, it navigates to `/dashboard`, which triggers `AuthenticatedApp` to redirect to `/login`.
2. **`AuthenticatedApp` Error Masking (`frontend/src/App.jsx` lines 31–41):**
   - `if (!user) return <Navigate to="/login" replace />` executes before `if (authError)`. When `/auth/me` fails with a network/5xx error, `AuthenticatedApp`'s own retry UI is unreachable dead code because `user` is `null` (though `/login` does show `initializationError`).
3. **Stale UTC `today` Constant (`frontend/src/pages/GoalsPage.jsx` line 7):**
   - `const today = new Date().toISOString().slice(0, 10)` runs once at module import using UTC, causing date-input `min` discrepancies near local midnight or in long-lived sessions.
4. **Misleading AI Fallback Banner (`frontend/src/pages/ActionPlanPage.jsx` lines 260–262):**
   - Displays *"This plan was created with the built-in fallback planner because an AI provider was not available."* on every generated plan, even though the backend has no AI provider integration at all.
5. **No Goal Deep-Linking (`DashboardPage.jsx`, `GoalsPage.jsx` -> `ActionPlanPage.jsx`):**
   - Clicking a specific goal's `"View plan"` / `"Generate plan"` or dashboard mini-goal navigates to `/action-plan` without passing a goal ID/query param/anchor.
6. **Hardcoded Goal Category (`GoalsPage.jsx` line 239):**
   - Every goal card displays `PERSONAL GROWTH` statically.
7. **Dual / Conflicting CSS Theme Layers (`frontend/src/App.css`):**
   - Lines 1–448 contain an older navy theme overridden by lines 450–909 (`/* ASCEND design system */`), including duplicate `@media (max-width: 760px)` and `@media (max-width: 520px)` blocks, inflating bundle size (57.56 kB CSS) and risking subtle cascade regressions.

### Backend Bugs & Edge Cases
8. **Whitespace-Only Titles Accepted on Several Schemas (`backend/app/schemas.py`):**
   - `GoalCreate.title` strips whitespace and validates length >=3, but `GoalUpdate.title`, `TaskCreate.title`, `TaskUpdate.title`, and `ContributionCreate.title` do **not** strip whitespace, allowing `"   "` (3 spaces) to pass validation.
9. **Archived Tasks Accessible & Mutable by ID (`backend/app/routes/tasks.py`):**
   - `GET /tasks` filters `Task.is_archived.is_(False)`, but `GET /tasks/{id}`, `PATCH /tasks/{id}`, and `DELETE /tasks/{id}` use `get_owned_task`, which does not filter `is_archived`, allowing archived tasks to be toggled or deleted via API.
10. **Goal Status Default Mismatch (`models.py` vs `database.py`):**
    - `Goal.status` defaults to `'not_started'` in `models.py`, whereas `migrate_existing_schema` in `database.py` adds `status` with `DEFAULT 'in_progress'`.
11. **`GoalUpdate` Validator Error Message Mismatch (`schemas.py` lines 101–111):**
    - Rejects `null` for `description`, `learning_style`, and `learning_constraints` in addition to `title`, `status`, `skill_level`, `weekly_available_hours`, yet the error message omits the first three.
12. **Duplicate Goal Title Not Checked on `PATCH /goals/{id}` (`routes/goals.py`):**
    - `POST /goals` blocks duplicate case-insensitive titles per user, while `PATCH /goals/{id}` allows renaming a goal to match an existing goal's title.
13. **Planner Scheduling & Capacity Edge Cases (`services/plan_generation.py`):**
    - `day_offset = min(6, minutes_in_week // 60)` ignores `occupied_minutes[week_index]`, allowing new tasks to stack onto the same day as preserved tasks.
    - `task_limit = min(6, max(2, available_minutes // 60))` forces at least 2 tasks (min 60 total minutes across 2×30m) even if `available_minutes < 60` due to preserved tasks, resulting in `422` failure instead of adapting or explaining cleanly.
    - `routes/goals.py` lines 173–186 perform `db.rollback()`, touch `Goal.updated_at = Goal.updated_at`, and re-check existing plan state—a concurrency vestige from when LLM calls took seconds.
14. **Cascade Mismatch (`models.py`):**
    - `tasks.milestone_id` SQL FK has `ON DELETE SET NULL`, while `Milestone.tasks` ORM relationship specifies `cascade="all, delete-orphan"`.

### Repository / Hygiene Defects
15. **`README.md` Unresolved Merge Conflict:** Root `README.md` contains raw Git conflict markers (`<<<<<<< HEAD`, `=======`, `>>>>>>>`).
16. **`frontend/README.md` Corrupted:** Contains only `def namne ( s ):`.
17. **Unused Assets & Dependencies:** `frontend/src/assets/hero.png`, `frontend/public/icons.svg`, `frontend/public/favicon.svg`, and backend `httpx` dependency (plus `LLM_*` keys in `.env.example`) are unused.
18. **Local Test Environment Gap:** `.venv-1` in root lacks `pwdlib`/`pytest` (so `pytest` failed with `ModuleNotFoundError: No module named 'pwdlib'` during audit); `backend/.venv` is absent.

---

## 2. Architectural Limitations

1. **No Real Migration Framework:** Startup `ALTER TABLE` inspection cannot rename/drop columns, alter constraints, or manage multi-worker race conditions.
2. **N+1 API Fetching & Full-Page Reloads:** `GoalsPage` and `ActionPlanPage` issue `1 + N` HTTP requests on load and re-fetch every goal and plan on every single task toggle/edit.
3. **No Pagination or Filtering:** `GET /goals`, `GET /tasks`, and `GET /contributions` return unbounded lists.
4. **No Rate Limiting or Brute-Force Lockout:** `/auth/login` and `/auth/signup` lack IP/account throttling.
5. **Origin Middleware Bypassable by Missing `Origin`:** Non-browser HTTP clients without an `Origin` header bypass `validate_request_origin` (acceptable for API clients, though worth formalizing CSRF strategy in rebuild).
6. **Zero Frontend Automated Tests:** No unit, component, or E2E tests exist for React UI or flows.
7. **Synchronous SQLAlchemy + SQLite Lock Contention:** Under concurrent writes, SQLite file locking will serialize or raise busy errors without retry/async Postgres pooling.
8. **Session Cleanup:** Expired rows in `user_sessions` are only deleted lazily if presented in a cookie; abandoned sessions accumulate indefinitely.

---

## 3. Rebuild Requirements & Recommendations

### Must Preserve (Core Product Contract)
1. **Privacy & Account Isolation:** Server-side revocable `HttpOnly` sessions (or equivalent secure token architecture), Argon2 password hashing, strict per-user resource scoping (`404` on foreign access), and safe legacy data isolation.
2. **Domain Model Core:** `User` -> `Goal` (with skill level, weekly hours, deadline, learning style, constraints, status) -> `Milestone` (ordered, target date) -> `Task` (scheduled date, duration, completion criteria, completion state, soft-archive preservation) + `Contribution` + `Progress` (strictly derived from real DB records).
3. **Plan Regeneration Safety Invariant:** Never destroy a user's completed tasks or manually added tasks when regenerating a plan.
4. **Honest UX & Accessibility:** Clear loading/error/empty states, `aria-*` attributes, keyboard navigation, and transparent provenance.

### Must Fix / Redesign in Rebuild
1. **Intentional AI vs. Deterministic Strategy:** Decide explicitly whether ASCEND uses real LLM-powered planning (with deterministic fallback) OR purely deterministic/curated planning—and align config, schema, and UI copy accordingly.
2. **Complete Disconnected Features:**
   - Connect Challenges to backend persistence (`Challenge` + `UserChallenge` progress) OR remove the half-stubbed API/UI split.
   - Expose `Contribution.description`, editing, and `DELETE /contributions/{id}` in the UI.
   - Allow editing/setting `estimated_minutes`, `completion_criteria`, `scheduled_date`, and `milestone_id` on manual tasks.
3. **Modern Frontend Architecture:**
   - Adopt TypeScript, unified design tokens (single CSS system / Tailwind), centralized query/cache layer (e.g., TanStack Query) to eliminate N+1 fetches and full-page reloads, and dedicated goal detail routes (`/goals/:goalId`).
   - Fix `Brand` navigation target based on auth state and add proper 404/error boundaries.
4. **Production Backend Foundations:**
   - Use **Alembic** for versioned migrations (disable runtime `ALTER TABLE`).
   - Add pagination, rate limiting on auth endpoints, scheduled/TTL cleanup for expired sessions, consistent whitespace trimming on all schemas, and automated CI running both backend (`pytest`) and frontend (`lint`, `typecheck`, `test`, `build`).
