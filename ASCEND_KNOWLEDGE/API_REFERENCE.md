# ASCEND — API Reference & Security Mechanisms

> **Base URL (Local Dev):** `http://localhost:8000` (`backend/app/main.py`)
> **Interactive Docs:** `/docs` (Swagger UI), `/openapi.json` (FastAPI built-in)
> **Total Endpoints:** 17

---

## 1. Global Cross-Cutting Concerns

### Authentication & Sessions (`backend/app/auth.py`)
- **Mechanism:** Opaque 32-byte URL-safe random token (`secrets.token_urlsafe(32)`) stored in `HttpOnly` cookie `ascend_session`.
- **Storage:** Only the SHA-256 hex digest (`digest_session_token`) is persisted in `user_sessions.token_hash`.
- **Cookie Flags:** `httponly=True`, `secure=AUTH_COOKIE_SECURE` (`false` default), `samesite=AUTH_COOKIE_SAMESITE` (`lax` default), `max_age=AUTH_SESSION_DAYS * 86400` (`14` days default), `path="/"`.
- **Expiration:** Checked on `get_current_user`; expired sessions are deleted from DB and return `401 Unauthorized`.

### CSRF / Origin Protection (`backend/app/main.py`)
- `validate_request_origin` middleware intercepts `POST`, `PUT`, `PATCH`, `DELETE`.
- If an `Origin` header is present and not in `settings.allowed_origins`, rejects immediately with `403 {"detail": "Untrusted request origin"}`.
- **CORS:** `CORSMiddleware` enables `allow_credentials=True` for `settings.allowed_origins`.

### Ownership & Authorization
- All endpoints except `GET /health`, `POST /auth/signup`, `POST /auth/login`, `GET /challenges`, and `GET /challenges/{challenge_id}` require `Depends(get_current_user)`.
- Accessing or mutating another user's or legacy (`user_id IS NULL`) `goal`, `task`, or `contribution` returns `404 Not Found` (preventing ID enumeration).

---

## 2. Endpoint Reference

### 2.1 Health
#### `GET /health`
- **Auth:** Public
- **Response (`200 OK`):** `{"status": "ok"}`

---

### 2.2 Authentication (`/auth`)

#### `POST /auth/signup`
- **Auth:** Public (Origin-checked if `Origin` header set)
- **Request (`SignupRequest`):**
  ```json
  {
    "full_name": "string (2..120, stripped >=2 chars)",
    "email": "EmailStr (<=320, trimmed & lowercased)",
    "password": "string (12..128, upper+lower+digit+ASCII symbol)",
    "confirm_password": "string (12..128, must match password)"
  }
  ```
- **Responses:**
  - `201 Created`: `{"user": {"id", "full_name", "email", "created_at"}}` + sets `ascend_session` cookie.
  - `409 Conflict`: `"An account with this email already exists"`
  - `422 Unprocessable Content`: Validation failure.

#### `POST /auth/login`
- **Auth:** Public
- **Request (`LoginRequest`):** `{"email": "EmailStr", "password": "string (1..128)"}`
- **Responses:**
  - `200 OK`: `AuthResponse` + sets `ascend_session` cookie.
  - `401 Unauthorized`: `"Invalid email or password"` (timing-safe dummy Argon2 verification when email missing).

#### `GET /auth/me`
- **Auth:** Required (`ascend_session`)
- **Responses:**
  - `200 OK`: `UserRead` (`id`, `full_name`, `email`, `created_at`).
  - `401 Unauthorized`: `"Authentication required"`.

#### `POST /auth/logout`
- **Auth:** Required (`ascend_session`)
- **Behavior:** Deletes session row from `user_sessions` and clears `ascend_session` cookie.
- **Response (`204 No Content`):** Empty body.

---

### 2.3 Goals (`/goals`)

#### `POST /goals`
- **Auth:** Required
- **Request (`GoalCreate`):**
  ```json
  {
    "title": "string (3..120, stripped >=3)",
    "description": "string (default '', <=2000)",
    "status": "not_started | in_progress | completed (default 'not_started')",
    "deadline": "YYYY-MM-DD | null (optional)",
    "skill_level": "string (1..40)",
    "weekly_available_hours": "int (1..168)",
    "learning_style": "string (default '', <=120)",
    "learning_constraints": "string (default '', <=2000)"
  }
  ```
- **Responses:**
  - `201 Created`: `GoalRead`
  - `409 Conflict`: `"A goal with this title already exists. Open the existing goal instead."` (case-insensitive trimmed check per user).

#### `GET /goals`
- **Auth:** Required
- **Response (`200 OK`):** `list[GoalRead]` ordered by `created_at DESC`.

#### `GET /goals/{goal_id}`
- **Auth:** Required (owner check)
- **Responses:** `200 OK` (`GoalRead`) | `404 Not Found` (`"Goal not found"`).

#### `PATCH /goals/{goal_id}`
- **Auth:** Required (owner check)
- **Request (`GoalUpdate`):** All `GoalCreate` fields optional. Null rejected for `title`, `description`, `skill_level`, `weekly_available_hours`, `learning_style`, `learning_constraints`, `status` if explicitly provided (`deadline` may be `null`).
- **Responses:** `200 OK` (`GoalRead`) | `404` | `422`. *(Note: Does NOT re-check duplicate title on rename.)*

#### `DELETE /goals/{goal_id}`
- **Auth:** Required (owner check)
- **Behavior:** Deletes goal and cascades to all `milestones` and `tasks`.
- **Response:** `204 No Content` | `404`.

---

### 2.4 Action Plans (`/goals/{goal_id}/plan`)

#### `GET /goals/{goal_id}/plan`
- **Auth:** Required (owner check)
- **Response (`200 OK`, `GoalPlanRead`):**
  ```json
  {
    "goal_id": "uuid",
    "source": "ai | fallback | null",
    "generated_at": "datetime | null",
    "milestones": [
      {
        "id": "uuid",
        "goal_id": "uuid",
        "title": "string",
        "description": "string",
        "sequence": 1,
        "target_date": "YYYY-MM-DD",
        "tasks": ["TaskRead... (non-archived only)"]
      }
    ],
    "unassigned_tasks": ["TaskRead... (milestone_id is null OR milestone is archived)"],
    "next_action": "TaskRead | null (first uncompleted active task by scheduled_date NULLS LAST, created_at ASC)"
  }
  ```
  *(Note: Active milestones that have 0 active tasks are omitted from `milestones`.)*

#### `POST /goals/{goal_id}/plan`
- **Auth:** Required (owner check)
- **Request (`PlanGenerateRequest`):** `{"force": false}`
- **Responses:**
  - `200 OK`: `GoalPlanRead`
  - `409 Conflict`: `"This goal already has actions. Confirm replacement before generating a new plan."` (when tasks, milestones, or `plan_generated_at` exist and `force` is `false`).
  - `422 Unprocessable Content`: When `deadline` is missing, in the past, or capacity cannot fit scheduled tasks.

---

### 2.5 Tasks (`/tasks`)

#### `POST /tasks`
- **Auth:** Required
- **Request (`TaskCreate`):**
  ```json
  {
    "goal_id": "uuid (must belong to user)",
    "title": "string (3..160)",
    "milestone": "string | null (<=120)",
    "milestone_id": "uuid | null (must belong to goal_id)",
    "completed": "bool (default false)",
    "deadline": "YYYY-MM-DD | null",
    "scheduled_date": "YYYY-MM-DD | null",
    "estimated_minutes": "int (1..1440) | null",
    "completion_criteria": "string (<=2000) | null"
  }
  ```
- **Responses:** `201 Created` (`TaskRead`) | `404` (`goal_id` not owned) | `422` (`milestone_id` mismatch).

#### `GET /tasks`
- **Auth:** Required
- **Query Params:** `goal_id` (optional, 1..36 chars)
- **Behavior:** Returns non-archived tasks (`is_archived = False`) joined to user's goals, ordered by `created_at DESC`.
- **Response:** `200 OK` (`list[TaskRead]`).

#### `GET /tasks/{task_id}`
- **Auth:** Required (owner check via `Goal.user_id`)
- **Quirk:** Does **not** filter `is_archived`, so archived tasks return `200 OK`.
- **Response:** `200 OK` (`TaskRead`) | `404`.

#### `PATCH /tasks/{task_id}`
- **Auth:** Required (owner check)
- **Request (`TaskUpdate`):** All `TaskCreate` fields optional; rejects `null` for `goal_id`, `title`, `completed`. Validates `goal_id` ownership and `milestone_id` belongs to `target_goal_id`.
- **Responses:** `200 OK` (`TaskRead`) | `404` | `422`.

#### `DELETE /tasks/{task_id}`
- **Auth:** Required (owner check)
- **Response:** `204 No Content` | `404`.

---

### 2.6 Challenges (`/challenges` — Demo Content)

#### `GET /challenges`
- **Auth:** None (Public)
- **Response (`200 OK`):** 3 static `ChallengeRead` objects (`curious-observation`, `share-a-skill`, `local-changemakers`), all with `demo: true`.

#### `GET /challenges/{challenge_id}`
- **Auth:** None (Public)
- **Responses:** `200 OK` (`ChallengeRead`) | `404 Not Found`.

---

### 2.7 Contributions (`/contributions`)

#### `POST /contributions`
- **Auth:** Required
- **Request (`ContributionCreate`):** `{"title": "3..160", "description": "0..2000", "contribution_type": "1..60", "evidence_url": "HttpUrl | null"}`
- **Response:** `201 Created` (`ContributionRead`).

#### `GET /contributions`
- **Auth:** Required
- **Response:** `200 OK` (`list[ContributionRead]` ordered by `created_at DESC`, scoped to `user.id`).

#### `GET /contributions/{contribution_id}`
- **Auth:** Required (owner check)
- **Response:** `200 OK` (`ContributionRead`) | `404`. *(Unused by frontend.)*

#### `DELETE /contributions/{contribution_id}`
- **Auth:** Required (owner check)
- **Response:** `204 No Content` | `404`. *(Unused by frontend.)*

---

### 2.8 Progress (`/progress`)

#### `GET /progress`
- **Auth:** Required
- **Response (`200 OK`, `ProgressRead`):**
  ```json
  {
    "total_goals": 0,
    "completed_goals": 0,
    "in_progress_goals": 0,
    "pending_goals": 0,
    "total_tasks": 0,
    "completed_tasks": 0,
    "pending_tasks": 0,
    "completion_percentage": 0,
    "goals": [
      {
        "goal_id": "uuid",
        "title": "string",
        "status": "not_started | in_progress | completed",
        "total_tasks": 0,
        "completed_tasks": 0,
        "completion_percentage": 0
      }
    ]
  }
  ```
