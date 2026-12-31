# ASCEND — MASTER CONTEXT (Primary Source of Truth for Rebuild)

> **Purpose:** This document is the single authoritative specification and architectural handoff for any future AI coding agent or engineer rebuilding **ASCEND** from scratch.
> **Audit Basis:** Full recursive inspection of `project ascend` (`backend/`, `frontend/`, `README.md`, `backend/data/skills_to_impact.db`).
> **Constraint Note:** All behaviors below are **VERIFIED** from source files unless explicitly marked **INFERRED** or **REBUILD TARGET**.

---

## 1. Product Identity & Core Mission

- **Name:** **ASCEND** (Backend title: *Skills to Impact API*; DB: `skills_to_impact.db`).
- **Tagline:** *"Turn Goals Into Growth."*
- **Mission:** Help individuals turn personal learning and impact intentions into structured, time-bounded milestones and scheduled weekly tasks, track database-verified progress, log real-world contributions, and explore community challenges—in a calm, private workspace.

---

## 2. Current Implementation Snapshot (What Actually Exists Today)

| Layer | Technology & Entry Point | Verified Reality |
| --- | --- | --- |
| **Frontend** | React `19.2.8`, Vite `8.3.0`, React Router `7.18.4`, plain CSS (`frontend/src/App.jsx`, `App.css`) | 9 routes (`/`, `/login`, `/signup`, 6 authenticated routes). No global state store; per-page `fetch()` with `credentials: 'include'`. Lint (`oxlint`) and `vite build` pass. |
| **Backend** | FastAPI `>=0.115`, SQLAlchemy `>=2.0`, Pydantic Settings, `pwdlib[argon2]` (`backend/app/main.py`) | 17 endpoints across `auth`, `goals`, `tasks`, `challenges`, `contributions`, `progress`, `health`. Synchronous SQLAlchemy sessions. |
| **Database** | SQLite (`backend/data/skills_to_impact.db`), PostgreSQL-capable via `psycopg` | 6 tables (`users`, `user_sessions`, `goals`, `milestones`, `tasks`, `contributions`). Startup `create_all` + additive `ALTER TABLE` migration. |
| **Planning Engine** | `backend/app/services/plan_generation.py` | **100% deterministic local Python planner & weekly capacity scheduler.** No AI/LLM calls exist, despite leftover `LLM_*` keys in `.env.example` and stale UI copy. |
| **Auth & Security** | `backend/app/auth.py`, `main.py` | Argon2 password hashing, timing-safe login, SHA-256 hashed opaque tokens in `HttpOnly` cookie `ascend_session`, `Origin` header CSRF guard on mutating methods, per-user `404` isolation. |

---

## 3. Authoritative Domain Model & Invariants

### Core Entities & Ownership
1. **`User`** (`id`, `full_name`, `email` [unique, lowercased], `password_hash`, `created_at`)
2. **`UserSession`** (`token_hash` [PK, SHA-256 of cookie], `user_id` [FK CASCADE], `expires_at`, `created_at`)
3. **`Goal`** (`id`, `user_id` [FK SET NULL], `title`, `description`, `status` [`not_started` | `in_progress` | `completed`], `deadline`, `skill_level`, `weekly_available_hours` [1..168], `learning_style`, `learning_constraints`, `plan_source` [`ai` | `fallback` | null], `plan_generated_at`, `created_at`, `updated_at`)
4. **`Milestone`** (`id`, `goal_id` [FK CASCADE], `title`, `description`, `sequence`, `target_date`, `is_archived`, `created_at`)
5. **`Task`** (`id`, `goal_id` [FK CASCADE], `milestone_id` [FK SET NULL], `milestone` [legacy string], `title`, `completed`, `is_archived`, `deadline`, `scheduled_date`, `estimated_minutes`, `completion_criteria`, `created_at`, `updated_at`)
6. **`Contribution`** (`id`, `user_id` [FK SET NULL], `title`, `description`, `contribution_type`, `evidence_url`, `created_at`)

### Non-Negotiable Business Invariants
1. **Strict Multi-Tenant Isolation:** Every `Goal`, `Milestone`, `Task`, and `Contribution` read/write is scoped to `current_user.id`. Unauthorized or legacy (`user_id IS NULL`) lookups MUST return `404` (never `403`, preventing ID enumeration).
2. **Non-Destructive Plan Regeneration:** Regenerating a plan (`POST /goals/{id}/plan` with `force=true`) MUST:
   - Require explicit confirmation (`409 Conflict` if `force=false` and tasks/milestones/`plan_generated_at` exist).
   - Soft-archive (`is_archived=True`) active milestones and unfinished milestone-linked tasks.
   - **Preserve** all completed tasks and all manually created tasks (`milestone_id IS NULL`) as `unassigned_tasks`.
   - Account for preserved tasks' `scheduled_date` + `estimated_minutes` when scheduling replacement tasks within `weekly_available_hours * 60`.
   - Deduplicate generated task titles (normalized casefold/whitespace) against preserved tasks.
3. **Honest Progress Calculation:** Progress metrics MUST be computed strictly from persisted non-archived tasks (`round(completed / total * 100)` or `0`). `Goal.status` is user-controlled and independent of task completion percentage.
4. **Password & Session Hygiene:** Passwords >=12 chars with upper, lower, digit, and ASCII symbol; never store plaintext tokens or expose `password_hash` in responses.

---

## 4. Complete Contract Map (Routes & Endpoints)

### Frontend Routes
- Public: `/` (`LandingPage`), `/login` (`AuthPage`), `/signup` (`AuthPage`)
- Protected (`AppShell`): `/dashboard` (`DashboardPage`), `/goals` (`GoalsPage`), `/action-plan` (`ActionPlanPage`), `/challenges` (`ChallengesPage`), `/contributions` (`ContributionsPage`), `/progress` (`ProgressPage`)

### Backend API Endpoints
- `GET /health`
- `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`
- `POST /goals`, `GET /goals`, `GET /goals/{goal_id}`, `PATCH /goals/{goal_id}`, `DELETE /goals/{goal_id}`
- `GET /goals/{goal_id}/plan`, `POST /goals/{goal_id}/plan`
- `POST /tasks`, `GET /tasks?goal_id=...`, `GET /tasks/{task_id}`, `PATCH /tasks/{task_id}`, `DELETE /tasks/{task_id}`
- `GET /challenges`, `GET /challenges/{challenge_id}` *(demo, public)*
- `POST /contributions`, `GET /contributions`, `GET /contributions/{contribution_id}`, `DELETE /contributions/{contribution_id}`
- `GET /progress`

---

## 5. Known Gaps, Bugs & Drift to Resolve in Rebuild

A rebuilding agent MUST address these verified discrepancies rather than blindly copying them:
1. **AI vs. Fallback Drift:** `backend/.env.example` (`LLM_*`), `requirements.txt` (`httpx`), and `ActionPlanPage.jsx` ("AI provider was not available") imply an AI planner that was removed from `plan_generation.py`. Decide on the target architecture (real AI + fallback, or pure deterministic planner) and align all layers.
2. **Disconnected Features:**
   - `ChallengesPage.jsx` hardcodes data and uses volatile `useState` instead of calling `/challenges` or persisting joined challenges.
   - `ContributionsPage.jsx` omits `description` and `DELETE /contributions/{id}` even though the backend implements both.
   - Task UI cannot set/edit `estimated_minutes`, `completion_criteria`, or link a manual task to a `milestone_id`.
3. **Validation & Query Bugs:**
   - Strip whitespace before `min_length` validation on ALL title schemas (`GoalUpdate`, `TaskCreate`, `TaskUpdate`, `ContributionCreate`), not just `GoalCreate`.
   - Enforce duplicate goal title check on `PATCH /goals/{id}` too.
   - Exclude `is_archived=True` tasks in `GET/PATCH/DELETE /tasks/{id}`.
   - Unify `Goal.status` default (`not_started` everywhere) and replace startup `ALTER TABLE` with **Alembic**.
4. **Frontend Quality & UX Bugs:**
   - Fix `Brand.jsx` hardcoding `/dashboard` when user is unauthenticated.
   - Fix `AuthenticatedApp` checking `!user` before `authError`.
   - Eliminate N+1 fetching (`GoalsPage` / `ActionPlanPage`) and dual CSS theme blocks in `App.css`.
   - Add goal-specific route/selection (`/goals/:id` or `/action-plan?goalId=...`).
5. **Repo Hygiene:** Root `README.md` has unresolved Git merge markers; `frontend/README.md` is corrupted (`def namne ( s ):`); `hero.png`, `icons.svg`, `favicon.svg` are unused.

---

## 6. Knowledge Base Index (`ASCEND_KNOWLEDGE/`)

| File | Contents |
| --- | --- |
| [PROJECT_VISION.md](./PROJECT_VISION.md) | Vision, purpose, product philosophy, rebuild objectives |
| [FEATURES.md](./FEATURES.md) | Complete feature matrix (verified vs. partial vs. removed) |
| [USER_FLOW.md](./USER_FLOW.md) | Roles, permissions, route map, end-to-end user journeys |
| [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) | Frontend & backend component architecture, middleware, CSS layers |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | ER diagram, all 6 tables, cascades, migrations, live DB state |
| [API_REFERENCE.md](./API_REFERENCE.md) | All 17 endpoints, schemas, status codes, auth & CSRF mechanisms |
| [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md) | Validation rules, deterministic planner algorithm, scheduling, AI audit |
| [TECH_STACK.md](./TECH_STACK.md) | Exact dependencies, runtime versions, config keys, integrations |
| [REBUILD_REQUIREMENTS.md](./REBUILD_REQUIREMENTS.md) | Bug catalog (18 verified items), limitations, rebuild blueprint |
| [MASTER_CONTEXT.md](./MASTER_CONTEXT.md) | Primary source of truth & handoff guide (this file) |
