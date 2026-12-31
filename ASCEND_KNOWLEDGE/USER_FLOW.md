# ASCEND — User Roles, Journeys, Routes, and Navigation Flows

---

## 1. User Roles & Permissions

ASCEND currently implements a **two-state access model** (Anonymous Visitor vs. Authenticated User). There is **no** RBAC, admin panel, team workspace, or moderator role in the codebase.

| Role / State | Authentication | Accessible Routes (Frontend) | Accessible API Endpoints | Data Scope |
| --- | --- | --- | --- | --- |
| **Anonymous Visitor** | No valid `ascend_session` cookie | `/`, `/login`, `/signup` (all other routes redirect to `/login` or `/`) | `GET /health`, `POST /auth/signup`, `POST /auth/login`, `GET /challenges`, `GET /challenges/{id}` | Public/demo only |
| **Authenticated User** | Valid, unexpired `ascend_session` cookie | `/`, `/dashboard`, `/goals`, `/action-plan`, `/challenges`, `/contributions`, `/progress` (`/login` and `/signup` redirect to `/dashboard`) | All `/auth/*`, `/goals/*`, `/tasks/*`, `/contributions/*`, `/progress`, `/challenges/*`, `/health` | Strictly scoped to `user.id` (`404` returned for other users' or `user_id IS NULL` records) |
| **DB Operator** *(Out-of-band)* | Direct SQLite/Postgres access | N/A | N/A | Manual assignment of legacy `user_id IS NULL` records (`backend/README.md`) |

---

## 2. Frontend Routes & Navigation Map

Defined in `frontend/src/App.jsx`:

| Route | Component | Access | Page Title / Breadcrumb | Notes |
| --- | --- | --- | --- | --- |
| `/` | `LandingPage` | Public | Standalone landing layout | Header adapts CTA based on `isAuthenticated` |
| `/login` | `AuthPage (mode="login")` | Public (redirects to `/dashboard` if logged in) | Standalone auth layout | Switches to `/signup` |
| `/signup` | `AuthPage (mode="signup")` | Public (redirects to `/dashboard` if logged in) | Standalone auth layout | Switches to `/login` |
| `/dashboard` | `DashboardPage` | Protected (`AuthenticatedApp`) | `ASCEND / Overview` | Sidebar + Topbar + Footer (`AppShell`) |
| `/goals` | `GoalsPage` | Protected | `ASCEND / My goals` | Goal creation, editing, status, deletion |
| `/action-plan` | `ActionPlanPage` | Protected | `ASCEND / Action plan` | Plans, milestones, tasks across all goals |
| `/challenges` | `ChallengesPage` | Protected | `ASCEND / Challenges` | Shows `NEW` pill in sidebar; demo-only |
| `/contributions` | `ContributionsPage` | Protected | `ASCEND / Contributions` | Private contribution logger & list |
| `/progress` | `ProgressPage` | Protected | `ASCEND / Progress` | Aggregated stats & per-goal progress bars |
| `*` | `<Navigate>` | Catch-all | Redirects to `/dashboard` (if `user`) or `/` (if anonymous) | No 404 page exists |

### Navigation Entry & Cross-Page Links
```
LandingPage (/)
 ├── [Log in] ──────────────────────► AuthPage (/login) ──► onAuthenticated ──► /dashboard
 ├── [Sign up / Get started] ───────► AuthPage (/signup) ─► onAuthenticated ──► /dashboard
 └── [Open workspace] (if logged in)► /dashboard

AppShell (Protected Shell)
 ├── Sidebar Nav:
 │    ├── Overview (/dashboard)
 │    ├── My goals (/goals)
 │    ├── Action plan (/action-plan)
 │    ├── Challenges (/challenges) [NEW pill]
 │    ├── Contributions (/contributions)
 │    └── Progress (/progress)
 ├── Sidebar Footer: [About the platform] ──► LandingPage (/)
 ├── Brand Logo: ──► /dashboard  [BUG: Also targets /dashboard on /, /login, /signup!]
 └── Profile Footer: [Log out] ──► POST /auth/logout ──► /login

In-Page Cross-Links:
 ├── DashboardPage:
 │    ├── Welcome Banner [Create a goal] ──► /goals
 │    ├── Next Actions [View action plan / Generate an action plan] ──► /action-plan
 │    ├── Next Actions (0 goals) [Create your first goal] ──► /goals
 │    └── Goals Widget [+ / See all goals] ──► /goals; clicking any mini-goal ──► /action-plan
 ├── GoalsPage:
 │    ├── Post-create Banner [Generate my action plan] ──► /action-plan
 │    ├── Goal Card [View plan / Generate plan] ──► /action-plan (no goalId param)
 │    └── Empty State [Create your first goal] ──► opens inline form
 ├── ActionPlanPage:
 │    └── Empty State [Create a goal] ──► /goals
 └── ProgressPage:
      └── [Manage goals / Create a goal] ──► /goals
```

---

## 3. End-to-End User Journeys

### Journey A: App Initialization & Session Restoration
1. Browser loads SPA (`main.jsx` -> `App.jsx`).
2. `App.jsx` runs `useEffect` calling `GET /auth/me` with `credentials: 'include'`.
3. While pending and user visits a protected route, `AuthenticatedApp` renders `"Loading your secure workspace…"`.
4. **Outcomes:**
   - `200 OK`: `user` state is populated; protected routes render `AppShell` + `<Outlet />`; `/login` and `/signup` redirect to `/dashboard`.
   - `401 Unauthorized`: `user` stays `null` (no error banner shown); protected routes redirect to `/login`.
   - Network / timeout / `5xx`: `authError` is populated; on `/login` or `/signup` an alert with `"Retry connection"` appears. *(Note: On protected routes, because `!user` is checked before `authError` in `AuthenticatedApp`, the user is redirected to `/login` where `initializationError` is rendered.)*

### Journey B: New User Onboarding -> First Goal -> Action Plan -> Task Completion
1. Visitor opens `/` -> clicks `"Get started"` or `"Sign up"` -> navigates to `/signup`.
2. Submits `full_name`, `email`, `password` (>=12 chars, mixed classes + ASCII symbol), `confirm_password`.
3. Client validates via HTML5 `reportValidity()` + `passwordStrengthPattern` regex -> `POST /auth/signup` -> Backend creates `User` + `UserSession`, sets `ascend_session` cookie -> `App` sets `user` and navigates to `/dashboard`.
4. Dashboard fetches `GET /goals`, `GET /tasks`, `GET /progress` in parallel. Shows all zeros and `"Create a goal"` CTA.
5. User navigates to `/goals`. Because `goals.length === 0`, the creation form auto-opens.
6. User submits goal (`title`, `description`, `deadline` >= today, `skill_level`, `weekly_available_hours`, `learning_style`, `learning_constraints`) -> `POST /goals` (`201 Created`).
7. Green confirmation banner appears: `“{title}” is saved. Next, generate a scheduled action plan for this goal.` User clicks `"Generate my action plan"` -> navigates to `/action-plan`.
8. `ActionPlanPage` fetches `GET /goals` and `GET /goals/{id}/plan` for each goal. Shows empty plan state with `"Generate my action plan"` button.
9. User clicks `"Generate my action plan"` -> `POST /goals/{id}/plan` (`{ force: false }`) -> Backend runs deterministic planner + scheduler, creates `Milestone` and `Task` rows, updates `Goal.plan_source = "fallback"` and `Goal.plan_generated_at`, returns `GoalPlanRead`.
10. Frontend reloads all goals & plans; renders `"Deterministic fallback plan"` badge, provenance notice, `"Next action"` highlight box, numbered milestones, and `TaskRow` items with scheduled dates, durations, and `"Done when:"` criteria.
11. User checks a task checkbox on `/action-plan` or `/dashboard` -> `PATCH /tasks/{id}` (`{ completed: true }`) -> page reloads data -> completion count and `ProgressRing` percentages update on `/dashboard`, `/goals`, `/action-plan`, and `/progress`.

### Journey C: Plan Regeneration (Protecting Completed & Manual Work)
1. User edits a goal's deadline or hours on `/goals`, or adds a manual task via `"+ Add a task"` on `/action-plan`, or completes some generated tasks.
2. User clicks `"Regenerate plan"` on `/action-plan`.
3. Frontend detects existing tasks or plan and triggers `window.confirm`: *"Update this plan? Unfinished generated tasks will be archived. Completed tasks and manually added tasks will be kept."*
4. On confirm -> `POST /goals/{id}/plan` with `{ force: true }`.
5. Backend marks active milestones and unfinished milestone-linked tasks as `is_archived = True`, preserves completed tasks and `milestone_id IS NULL` tasks, schedules replacement milestones/tasks around preserved tasks' time slots, and commits.
6. Frontend reloads and renders new milestones plus an `"Other actions"` section containing preserved completed/manual tasks (`unassigned_tasks`).

### Journey D: Logging Contributions & Exploring Demo Challenges
1. User visits `/contributions` -> `GET /contributions` loads saved private items.
2. User submits `title`, `contribution_type`, and optional `evidence_url` -> `POST /contributions` -> prepends new item to state and shows confirmation message.
3. User visits `/challenges` -> sees `DEMO CONTENT` banner and 3 hardcoded cards -> clicking `"Explore this challenge"` toggles local state only (not saved to DB).
4. User clicks `"Log out"` in sidebar -> `POST /auth/logout` -> revokes DB session, clears cookie, sets `user = null`, navigates to `/login`.
