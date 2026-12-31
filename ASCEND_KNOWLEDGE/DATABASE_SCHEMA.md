# ASCEND — Database Schemas and Relationships

> **Verified From:** `backend/app/models.py`, `backend/app/database.py`, and direct schema inspection of `backend/data/skills_to_impact.db`.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ user_sessions : "has (CASCADE)"
    users ||--o{ goals : "owns (SET NULL)"
    users ||--o{ contributions : "owns (SET NULL)"
    goals ||--o{ milestones : "contains (CASCADE)"
    goals ||--o{ tasks : "contains (CASCADE)"
    milestones ||--o{ tasks : "groups (SET NULL)"

    users {
        string id PK "UUID4 (36)"
        string full_name "120, NOT NULL"
        string email UK "320, NOT NULL, INDEX"
        string password_hash "512, NOT NULL"
        datetime created_at "TZ, NOT NULL"
    }

    user_sessions {
        string token_hash PK "SHA-256 hex (64)"
        string user_id FK "-> users.id, NOT NULL, INDEX"
        datetime expires_at "TZ, NOT NULL, INDEX"
        datetime created_at "TZ, NOT NULL"
    }

    goals {
        string id PK "UUID4 (36)"
        string user_id FK "-> users.id, NULLABLE, INDEX"
        string title "120, NOT NULL"
        text description "NOT NULL"
        string status "20, NOT NULL"
        date deadline "NULLABLE"
        string skill_level "40, NOT NULL"
        int weekly_available_hours "NOT NULL"
        string learning_style "120, NOT NULL"
        text learning_constraints "NOT NULL"
        string plan_source "20, NULLABLE"
        datetime plan_generated_at "TZ, NULLABLE"
        datetime created_at "TZ, NOT NULL"
        datetime updated_at "TZ, NOT NULL"
    }

    milestones {
        string id PK "UUID4 (36)"
        string goal_id FK "-> goals.id, NOT NULL"
        string title "160, NOT NULL"
        text description "NOT NULL"
        int sequence "NOT NULL"
        date target_date "NOT NULL"
        bool is_archived "NOT NULL, DEFAULT FALSE"
        datetime created_at "TZ, NOT NULL"
    }

    tasks {
        string id PK "UUID4 (36)"
        string goal_id FK "-> goals.id, NOT NULL, INDEX"
        string title "160, NOT NULL"
        string milestone "120, NULLABLE"
        string milestone_id FK "-> milestones.id, NULLABLE"
        bool completed "NOT NULL"
        bool is_archived "NOT NULL, DEFAULT FALSE"
        date deadline "NULLABLE"
        date scheduled_date "NULLABLE"
        int estimated_minutes "NULLABLE"
        text completion_criteria "NULLABLE"
        datetime created_at "TZ, NOT NULL"
        datetime updated_at "TZ, NOT NULL"
    }

    contributions {
        string id PK "UUID4 (36)"
        string user_id FK "-> users.id, NULLABLE, INDEX"
        string title "160, NOT NULL"
        text description "NOT NULL"
        string contribution_type "60, NOT NULL"
        string evidence_url "2048, NULLABLE"
        datetime created_at "TZ, NOT NULL"
    }
```

---

## 2. Table Specifications

### 2.1 `users`
| Column | SQLAlchemy Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `String(36)` | `PRIMARY KEY`, default `str(uuid4())` | UUIDv4 string |
| `full_name` | `String(120)` | `NOT NULL` | Trimmed, >=2 chars in schema |
| `email` | `String(320)` | `NOT NULL`, `UNIQUE`, `INDEX` (`ix_users_email`) | Normalized lowercase on write/lookup |
| `password_hash` | `String(512)` | `NOT NULL` | Argon2 hash from `pwdlib` |
| `created_at` | `DateTime(timezone=True)` | `NOT NULL`, default `utc_now` | Stored naive UTC in SQLite |

### 2.2 `user_sessions`
| Column | SQLAlchemy Type | Constraints | Notes |
| --- | --- | --- | --- |
| `token_hash` | `String(64)` | `PRIMARY KEY` | SHA-256 hex digest of cookie token |
| `user_id` | `String(36)` | `FK -> users.id ON DELETE CASCADE`, `NOT NULL`, `INDEX` | Owning user |
| `expires_at` | `DateTime(timezone=True)` | `NOT NULL`, `INDEX` | `created_at + AUTH_SESSION_DAYS` |
| `created_at` | `DateTime(timezone=True)` | `NOT NULL`, default `utc_now` | |

### 2.3 `goals`
| Column | SQLAlchemy Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `String(36)` | `PRIMARY KEY`, default `uuid4()` | |
| `user_id` | `String(36)` | `FK -> users.id ON DELETE SET NULL`, `NULLABLE`, `INDEX` | Nullable for legacy pre-auth records |
| `title` | `String(120)` | `NOT NULL` | App enforces case-insensitive uniqueness per user |
| `description` | `Text` | `NOT NULL`, default `""` | |
| `status` | `String(20)` | `NOT NULL`, default `"not_started"` *(ORM)* / `"in_progress"` *(migration SQL)* | Allowed values: `not_started`, `in_progress`, `completed` |
| `deadline` | `Date` | `NULLABLE` | Required for plan generation, optional in `GoalCreate` |
| `skill_level` | `String(40)` | `NOT NULL` | |
| `weekly_available_hours` | `Integer` | `NOT NULL` | Validated `1..168` |
| `learning_style` | `String(120)` | `NOT NULL`, default `""` | |
| `learning_constraints` | `Text` | `NOT NULL`, default `""` | |
| `plan_source` | `String(20)` | `NULLABLE` | `"ai"` \| `"fallback"` \| `NULL` |
| `plan_generated_at` | `DateTime(timezone=True)` | `NULLABLE` | Timestamp of latest generated plan |
| `created_at` | `DateTime(timezone=True)` | `NOT NULL`, default `utc_now` | |
| `updated_at` | `DateTime(timezone=True)` | `NOT NULL`, `onupdate=utc_now` | |

### 2.4 `milestones`
| Column | SQLAlchemy Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `String(36)` | `PRIMARY KEY`, default `uuid4()` | |
| `goal_id` | `String(36)` | `FK -> goals.id ON DELETE CASCADE`, `NOT NULL` | No explicit index in ORM |
| `title` | `String(160)` | `NOT NULL` | |
| `description` | `Text` | `NOT NULL`, default `""` | |
| `sequence` | `Integer` | `NOT NULL` | 1-based ordering |
| `target_date` | `Date` | `NOT NULL` | Set to max `scheduled_date` of its active tasks |
| `is_archived` | `Boolean` | `NOT NULL`, default `False` | Soft-archived on plan regeneration |
| `created_at` | `DateTime(timezone=True)` | `NOT NULL`, default `utc_now` | |

### 2.5 `tasks`
| Column | SQLAlchemy Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `String(36)` | `PRIMARY KEY`, default `uuid4()` | |
| `goal_id` | `String(36)` | `FK -> goals.id ON DELETE CASCADE`, `NOT NULL`, `INDEX` | |
| `title` | `String(160)` | `NOT NULL` | |
| `milestone` | `String(120)` | `NULLABLE` | Legacy / manual free-text milestone label |
| `milestone_id` | `String(36)` | `FK -> milestones.id ON DELETE SET NULL`, `NULLABLE` | Links generated tasks to `Milestone` |
| `completed` | `Boolean` | `NOT NULL`, default `False` | |
| `is_archived` | `Boolean` | `NOT NULL`, default `False` | Soft-archived on plan regeneration |
| `deadline` | `Date` | `NULLABLE` | For generated tasks, equals `goal.deadline` |
| `scheduled_date` | `Date` | `NULLABLE` | Planned execution date |
| `estimated_minutes` | `Integer` | `NULLABLE` | 15–1440 for generated; 1–1440 in API |
| `completion_criteria` | `Text` | `NULLABLE` | Observable "Done when" text |
| `created_at` | `DateTime(timezone=True)` | `NOT NULL`, default `utc_now` | |
| `updated_at` | `DateTime(timezone=True)` | `NOT NULL`, `onupdate=utc_now` | |

### 2.6 `contributions`
| Column | SQLAlchemy Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `String(36)` | `PRIMARY KEY`, default `uuid4()` | |
| `user_id` | `String(36)` | `FK -> users.id ON DELETE SET NULL`, `NULLABLE`, `INDEX` | Nullable for legacy pre-auth records |
| `title` | `String(160)` | `NOT NULL` | |
| `description` | `Text` | `NOT NULL`, default `""` | Currently unused in frontend |
| `contribution_type` | `String(60)` | `NOT NULL` | Category string |
| `evidence_url` | `String(2048)` | `NULLABLE` | Validated HTTP/HTTPS URL |
| `created_at` | `DateTime(timezone=True)` | `NOT NULL`, default `utc_now` | |

---

## 3. Relationships, Cascades & Schema Quirks

1. **Cascade Discrepancy (`Milestone` -> `Task`):**
   - SQL DDL defines `milestone_id REFERENCES milestones(id) ON DELETE SET NULL`.
   - However, SQLAlchemy `Milestone.tasks` relationship defines `cascade="all, delete-orphan", passive_deletes=True`. Because milestones are never `db.delete()`d directly in routes (only soft-archived or cascade-deleted via `Goal`), this conflict hasn't triggered at runtime, but deleting a `Milestone` via ORM would delete its tasks while deleting via SQL would set `milestone_id = NULL`.
2. **Startup Additive Migration (`migrate_existing_schema` in `database.py`):**
   - Inspects existing columns and issues raw `ALTER TABLE ... ADD COLUMN` statements for columns added after initial v0 schema (`goals`: `user_id`, `status`, `learning_style`, `learning_constraints`, `plan_source`, `plan_generated_at`; `tasks`: `milestone_id`, `scheduled_date`, `estimated_minutes`, `completion_criteria`, `is_archived`; `milestones`: `is_archived`; `contributions`: `user_id`).
   - **Default mismatch:** `ALTER TABLE goals ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'in_progress'` differs from `Goal.status` ORM default `'not_started'`.
   - **SQLite constraint:** `ALTER TABLE` cannot alter column nullability, drop columns, or manage indexes; `README.md` recommends adopting Alembic for future evolution.
3. **Live Local Database Observation (`backend/data/skills_to_impact.db`):**
   - Verified row counts at audit time: `users: 1`, `user_sessions: 1`, `goals: 7` (6 with `user_id IS NULL`), `milestones: 102` (21 active, 81 archived), `tasks: 204` (44 active, 160 archived), `contributions: 0`.
   - Legacy unowned records (`user_id IS NULL`) remain in the DB and are intentionally hidden from all authenticated queries.
