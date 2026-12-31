# ASCEND 2.0 — Internal REST API Specification

> **Status:** Draft v1.0 — Pending User Approval
> **Base Path:** `/api/v1` (FastAPI router prefix; proxied via Next.js `/api/v1/[...path]` BFF)
> **Auth Header:** `Authorization: Bearer <supabase_access_token>` (except `/health`)

---

## 1. API Conventions

- **Pagination:** List endpoints (`goals`, `tasks`, `contributions`, `journal`, `activity`) accept `?limit=20&offset=0` (max `limit=100`) and return `{ "items": [...], "total": int, "limit": int, "offset": int }`.
- **Uniform Error Format:**
  ```json
  {
    "error": {
      "code": "CONFLICT_PLAN_EXISTS",
      "message": "Human-readable explanation",
      "details": {}
    }
  }
  ```
- **Resource Isolation:** Foreign or missing IDs always return `404 Not Found`.

---

## 2. Endpoint Groups

### 2.0 Next.js Server-Only Authentication Routes (`/api/auth/*`)
| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/signup` | Register via Supabase Auth; sets `HttpOnly` cookies if auto-confirmed, returns neutral response |
| `POST` | `/api/auth/login` | Authenticate via Supabase Auth; sets `HttpOnly` cookies; returns profile onboarding redirect |
| `POST` | `/api/auth/logout` | CSRF-checked logout; revokes session and clears auth cookies |
| `POST` | `/api/auth/forgot-password` | Sends password recovery email via Supabase Auth with uniform neutral response |
| `POST` | `/api/auth/reset-password` | Updates password for verified recovery/authenticated session |
| `POST` | `/api/auth/resend-verification` | Resends signup confirmation email with uniform neutral response |
| `GET` | `/api/auth/callback` | Exchanges PKCE `code` or `token_hash` safely; validates `next` against open redirects |
| `GET` | `/api/auth/session` | Returns `{ authenticated, user }` without exposing tokens (`Cache-Control: no-store, private`) |

### 2.1 Health & Profile (`/health`, `/profile`)
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Public liveness & DB connectivity check |
| `GET` | `/api/v1/profile` | Fetch current user's profile & preferences (creates default row if first login inside RLS transaction) |
| `PATCH` | `/api/v1/profile` | Update name, timezone, theme, weekly availability, learning style, learning interests, growth objectives, onboarding step |
| `POST` | `/api/v1/profile/onboarding` | Complete onboarding step (`onboarding_completed = true`, logs `activity_records`) |
| `DELETE` | `/api/v1/profile` | Permanently delete user data and Supabase Auth account (requires re-auth confirmation) |

### 2.2 Dashboard (`/dashboard`)
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/dashboard/summary` | Single-request payload: welcome metadata, active goals (with task counts), today's tasks, overdue count, weekly capacity (available vs allocated mins), upcoming deadlines, overall progress %, recent `activity_records` |

### 2.3 Goals & Roadmaps (`/goals`)
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/goals` | List goals with search (`q`), filters (`status`, `category`, `priority`), sort, and embedded summary counts |
| `POST` | `/api/v1/goals` | Create goal (enforces active duplicate title check -> `409`) |
| `GET` | `/api/v1/goals/{goal_id}` | Read single goal |
| `GET` | `/api/v1/goals/{goal_id}/workspace` | Combined Goal Workspace payload (goal, active plan revision, milestones with tasks, unassigned tasks, linked skills, linked contributions, recent journal entries) |
| `PATCH` | `/api/v1/goals/{goal_id}` | Update goal (re-checks active duplicate title -> `409`) |
| `POST` | `/api/v1/goals/{goal_id}/archive` | Soft-archive goal |
| `DELETE` | `/api/v1/goals/{goal_id}` | Hard delete goal and cascade children |
| `GET` | `/api/v1/goals/{goal_id}/plan` | Read active milestones, unassigned tasks, next action, active `plan_revision` |
| `GET` | `/api/v1/goals/{goal_id}/plan/revisions` | List historical `plan_revisions` for audit |
| `POST` | `/api/v1/goals/{goal_id}/plan/generate` | Deterministic rule-based plan generation (`{"confirm_replace": bool, "preview_only": bool}`). Returns `409` if existing active plan/tasks and `!confirm_replace`; `422` with structured capacity/deadline conflict details if infeasible |
| `POST` | `/api/v1/goals/{goal_id}/milestones` | Manually create a milestone |
| `PATCH` | `/api/v1/milestones/{milestone_id}` | Edit or reorder manual/active milestone |
| `DELETE` | `/api/v1/milestones/{milestone_id}` | Soft-archive or delete milestone (tasks preserved with `milestone_id = null`) |

### 2.4 Tasks (`/tasks`)
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/tasks` | Filter by `goal_id`, `milestone_id`, `status`, `priority`, `origin`, `view` (`today` \| `week` \| `overdue` \| `all`), `q` |
| `POST` | `/api/v1/tasks` | Create manual task (`goal_id`, optional `milestone_id`, `depends_on_task_id`, `scheduled_date`, `due_date`, `estimated_minutes`, `completion_criteria`, `priority`) |
| `GET` | `/api/v1/tasks/{task_id}` | Get non-archived task (`404` if archived unless `?include_archived=true`) |
| `PATCH` | `/api/v1/tasks/{task_id}` | Update fields, toggle completion (sets `completed_at`, optional `actual_minutes`, logs `activity_records`), or reschedule |
| `POST` | `/api/v1/tasks/{task_id}/reschedule` | Reschedule task (`target_date` or `mode: "next_available_slot"`) with capacity & dependency conflict check |
| `DELETE` | `/api/v1/tasks/{task_id}` | Delete task |

### 2.5 Calendar & Capacity Planner (`/planner`)
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/planner` | Query `?scale=day|week|month&date=YYYY-MM-DD`; returns scheduled tasks grouped by date, overdue tasks, available weekly capacity vs allocated minutes, and upcoming deadlines |

### 2.6 Progress & Analytics (`/analytics`)
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/analytics/overview` | Real DB-derived overall & per-goal progress, milestone completion, estimated vs actual effort, weekly activity series (configurable `?weeks=8`) |

### 2.7 Challenges (`/challenges`)
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/challenges` | List curated challenges (`?category=learn|make|connect`) along with user's current participation status |
| `POST` | `/api/v1/challenges/{challenge_id}/join` | Join challenge (`{"linked_goal_id": uuid | null}`) |
| `PATCH` | `/api/v1/challenges/participations/{participant_id}` | Toggle completed step IDs, update notes, mark completed or abandoned, link goal |

### 2.8 Skills & Impact Portfolio (`/portfolio`)
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/skills` | List user's skills with linked goal counts |
| `POST` | `/api/v1/skills` | Create skill (case-insensitive unique per user) |
| `PATCH` | `/api/v1/skills/{skill_id}` | Update skill proficiency/category/name |
| `DELETE` | `/api/v1/skills/{skill_id}` | Delete skill |
| `POST` | `/api/v1/goals/{goal_id}/skills` | Attach skill to goal |
| `DELETE` | `/api/v1/goals/{goal_id}/skills/{skill_id}` | Detach skill from goal |
| `GET` | `/api/v1/contributions` | List contributions (`?goal_id=...&category=...`) |
| `POST` | `/api/v1/contributions` | Create contribution |
| `PATCH` | `/api/v1/contributions/{contribution_id}` | Update contribution |
| `DELETE` | `/api/v1/contributions/{contribution_id}` | Delete contribution |
| `GET` | `/api/v1/portfolio/summary` | Unified private portfolio: acquired skills, completed goals/projects, contributions |

### 2.9 Growth Journal (`/journal`)
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/journal` | List reflections (`?entry_type=...&goal_id=...&q=...`) |
| `POST` | `/api/v1/journal` | Create reflection entry |
| `PATCH` | `/api/v1/journal/{entry_id}` | Edit reflection entry |
| `DELETE` | `/api/v1/journal/{entry_id}` | Delete reflection entry |
