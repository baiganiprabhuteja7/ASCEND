# ASCEND 2.0 — Database Design (Normalized PostgreSQL)

> **Status:** Draft v1.0 — Pending User Approval
> **Engine:** Supabase PostgreSQL (15+/16+) with Alembic versioned SQL migrations.
> **Strict Isolation:** Every user-owned table includes `user_id` (`uuid`, FK -> `auth.users.id ON DELETE CASCADE`) and PostgreSQL RLS policies.

---

## 1. Entity Evaluation & Normalization Decisions (Avoiding Redundancy)

Evaluating all 14 candidate entities requested in Section 9:

| Candidate Entity | Decision | Rationale |
| --- | --- | --- |
| `profiles` + `user_preferences` | **CONSOLIDATE into `profiles`** *(DEC-009, Pending Approval)* | 1:1 relationship with `auth.users`. Splitting preferences into a separate 1:1 table adds extra joins on every request without normalization benefit. All preference columns (`theme`, `timezone`, `default_weekly_hours`, `default_skill_level`, `preferred_learning_style`, `default_constraints`, `capacity_mode`) live cleanly on `profiles`. |
| `action_plans` + `plan_revisions` | **CONSOLIDATE into `plan_revisions`** *(DEC-010, Pending Approval)* | A goal has one active roadmap at a time and an ordered history of revisions (`version = 1, 2, ...`, `is_active`). A separate `action_plans` wrapper table duplicates `goals` 1:1. Keeping `plan_revisions` directly under `goals` captures active plan state + full regeneration audit cleanly. |
| `goals` | **KEEP** | Core user domain aggregate. |
| `milestones` | **KEEP** | Ordered phases inside a goal (manual or linked to a `plan_revision`). |
| `tasks` | **KEEP** | Atomic executable units with schedule, duration, priority, dependencies, and archival state. |
| `challenges` + `challenge_participants` | **KEEP BOTH** | Normalized M:N catalog (`challenges`) vs per-user persistent progress (`challenge_participants`). |
| `skills` + `goal_skills` | **KEEP BOTH** | Avoids duplicating skill strings across goals & portfolio; M:N junction connects goals to reusable skills. |
| `contributions` | **KEEP** | Private impact portfolio items optionally linked to `goal_id` and `skill_id`. |
| `journal_entries` | **KEEP** | Growth journal reflections optionally linked to `goal_id`. |
| `activity_records` | **KEEP** | Append-only event log powering Dashboard "Recent activity" and honest historical trends even if tasks/goals are later edited or archived. |

**Result:** **12 normalized tables** (zero redundant 1:1 tables, zero duplicated data).

---

## 2. Table Specifications

### 2.1 `public.profiles`
- **Ownership:** `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
- **Columns:**
  - `id` (`uuid`, PK) — matches `auth.users.id`
  - `full_name` (`varchar(120)`, `NOT NULL`, check `char_length(btrim(full_name)) >= 2`)
  - `email` (`varchar(320)`, `NOT NULL`, synced from auth)
  - `timezone` (`varchar(64)`, `NOT NULL`, default `'UTC'`)
  - `theme` (`varchar(10)`, `NOT NULL`, default `'dark'`, check `theme IN ('dark','light')`)
  - `default_weekly_hours` (`smallint`, `NOT NULL`, default `5`, check `1..168`)
  - `default_skill_level` (`varchar(40)`, `NOT NULL`, default `'beginner'`)
  - `preferred_learning_style` (`varchar(60)`, `NOT NULL`, default `'mixed'`)
  - `learning_interests` (`jsonb`, `NOT NULL`, default `'[]'::jsonb`)
  - `growth_objectives` (`text`, `NOT NULL`, default `''`)
  - `default_constraints` (`text`, `NOT NULL`, default `''`)
  - `capacity_mode` (`varchar(20)`, `NOT NULL`, default `'per_goal'`, check `IN ('per_goal','global')`)
  - `onboarding_step` (`smallint`, `NOT NULL`, default `1`, check `1..4`)
  - `onboarding_completed` (`boolean`, `NOT NULL`, default `false`)
  - `created_at`, `updated_at` (`timestamptz`, `NOT NULL`, default `now()`)
- **RLS:** `auth.uid() = id` for `SELECT`, `INSERT`, `UPDATE`, `DELETE`.

### 2.2 `public.goals`
- **Columns:**
  - `id` (`uuid`, PK, default `gen_random_uuid()`)
  - `user_id` (`uuid`, `NOT NULL`, FK -> `profiles(id) ON DELETE CASCADE`)
  - `title` (`varchar(120)`, `NOT NULL`, check `char_length(btrim(title)) >= 3`)
  - `description` (`text`, `NOT NULL`, default `''`)
  - `category` (`varchar(40)`, `NOT NULL`, default `'other'`)
  - `priority` (`varchar(16)`, `NOT NULL`, default `'medium'`, check `IN ('low','medium','high','critical')`)
  - `status` (`varchar(20)`, `NOT NULL`, default `'not_started'`, check `IN ('not_started','in_progress','completed','archived')`)
  - `skill_level` (`varchar(40)`, `NOT NULL`)
  - `target_date` (`date`, `NULLABLE`)
  - `weekly_available_hours` (`smallint`, `NOT NULL`, check `1..168`)
  - `learning_preferences` (`varchar(120)`, `NOT NULL`, default `'mixed'`)
  - `learning_constraints` (`text`, `NOT NULL`, default `''`)
  - `archived_at` (`timestamptz`, `NULLABLE`)
  - `created_at`, `updated_at` (`timestamptz`, `NOT NULL`)
- **Constraints & Indexes:**
  - Partial Unique Index `uq_goals_user_active_title` on `(user_id, lower(btrim(title))) WHERE status <> 'archived'` (prevents duplicate active titles on both create and update, while allowing re-use if old goal is archived).
  - Index `(user_id, status, priority)`, Index `(user_id, target_date)`.
- **Archival Policy:** Soft-archive sets `status = 'archived'` and `archived_at = now()`. Hard `DELETE` cascades to milestones, plan revisions, tasks, goal_skills.

### 2.3 `public.plan_revisions`
- **Columns:**
  - `id` (`uuid`, PK)
  - `goal_id` (`uuid`, `NOT NULL`, FK -> `goals(id) ON DELETE CASCADE`)
  - `user_id` (`uuid`, `NOT NULL`, FK -> `profiles(id) ON DELETE CASCADE`) *(denormalized for direct, zero-join RLS)*
  - `version` (`integer`, `NOT NULL`, check `version >= 1`)
  - `mode` (`varchar(20)`, `NOT NULL`, check `IN ('rule_engine','manual')`)
  - `is_active` (`boolean`, `NOT NULL`, default `true`)
  - `weekly_hours_snapshot` (`smallint`, `NOT NULL`)
  - `target_date_snapshot` (`date`, `NULLABLE`)
  - `rule_pack_key` (`varchar(60)`, `NULLABLE`) — e.g., `coding_python`, `general_structured`
  - `summary` (`text`, `NOT NULL`, default `''`)
  - `created_at` (`timestamptz`, `NOT NULL`)
- **Constraints & Indexes:**
  - `UNIQUE (goal_id, version)`
  - Partial Unique Index `uq_plan_revisions_one_active` on `(goal_id) WHERE is_active = true`

### 2.4 `public.milestones`
- **Columns:**
  - `id` (`uuid`, PK)
  - `goal_id` (`uuid`, `NOT NULL`, FK -> `goals(id) ON DELETE CASCADE`)
  - `user_id` (`uuid`, `NOT NULL`, FK -> `profiles(id) ON DELETE CASCADE`)
  - `plan_revision_id` (`uuid`, `NULLABLE`, FK -> `plan_revisions(id) ON DELETE SET NULL`)
  - `title` (`varchar(160)`, `NOT NULL`, check `char_length(btrim(title)) >= 2`)
  - `description` (`text`, `NOT NULL`, default `''`)
  - `sequence` (`integer`, `NOT NULL`, check `sequence >= 1`)
  - `target_date` (`date`, `NULLABLE`)
  - `origin` (`varchar(20)`, `NOT NULL`, default `'manual'`, check `IN ('manual','rule_engine')`)
  - `is_archived` (`boolean`, `NOT NULL`, default `false`)
  - `archived_at` (`timestamptz`, `NULLABLE`)
  - `created_at`, `updated_at` (`timestamptz`, `NOT NULL`)
- **Indexes:** `(goal_id, is_archived, sequence)`, `(user_id, is_archived)`.

### 2.5 `public.tasks`
- **Columns:**
  - `id` (`uuid`, PK)
  - `goal_id` (`uuid`, `NOT NULL`, FK -> `goals(id) ON DELETE CASCADE`)
  - `user_id` (`uuid`, `NOT NULL`, FK -> `profiles(id) ON DELETE CASCADE`)
  - `milestone_id` (`uuid`, `NULLABLE`, FK -> `milestones(id) ON DELETE SET NULL`)
  - `plan_revision_id` (`uuid`, `NULLABLE`, FK -> `plan_revisions(id) ON DELETE SET NULL`)
  - `depends_on_task_id` (`uuid`, `NULLABLE`, FK -> `tasks(id) ON DELETE SET NULL`, check `depends_on_task_id <> id`)
  - `title` (`varchar(160)`, `NOT NULL`, check `char_length(btrim(title)) >= 3`)
  - `description` (`text`, `NOT NULL`, default `''`)
  - `priority` (`varchar(16)`, `NOT NULL`, default `'medium'`, check `IN ('low','medium','high')`)
  - `status` (`varchar(20)`, `NOT NULL`, default `'todo'`, check `IN ('todo','in_progress','completed','archived')`)
  - `origin` (`varchar(20)`, `NOT NULL`, default `'manual'`, check `IN ('manual','rule_engine')`)
  - `scheduled_date` (`date`, `NULLABLE`)
  - `due_date` (`date`, `NULLABLE`)
  - `estimated_minutes` (`integer`, `NULLABLE`, check `estimated_minutes BETWEEN 1 AND 1440`)
  - `actual_minutes` (`integer`, `NULLABLE`, check `actual_minutes BETWEEN 1 AND 1440`)
  - `completion_criteria` (`text`, `NULLABLE`)
  - `completed_at` (`timestamptz`, `NULLABLE`)
  - `archived_at` (`timestamptz`, `NULLABLE`)
  - `created_at`, `updated_at` (`timestamptz`, `NOT NULL`)
- **Indexes:** `(user_id, status, scheduled_date)`, `(goal_id, status)`, `(milestone_id)`.
- **Note:** Resolves Ascend 1.0 Bug #14 (`Milestone.tasks` SQL `SET NULL` vs ORM `delete-orphan`) by using `ON DELETE SET NULL` consistently in both SQL and ORM, preserving completed tasks even if a milestone is removed/archived.

### 2.6 `public.challenges` (Curated System Catalog)
- **Columns:** `id` (`uuid`, PK), `slug` (`varchar(80)`, `UNIQUE NOT NULL`), `category` (`varchar(20)`, check `IN ('learn','make','connect')`), `title` (`varchar(160)`), `description` (`text`), `difficulty` (`varchar(30)`), `duration_days` (`smallint`, check `>= 1`), `steps` (`jsonb`, `NOT NULL` array of step objects `{id, title}`), `is_active` (`boolean`, default `true`), `created_at`.
- **RLS:** `SELECT` for `authenticated` where `is_active = true`; mutations restricted to `service_role`.

### 2.7 `public.challenge_participants`
- **Columns:** `id` (`uuid`, PK), `challenge_id` (`uuid`, FK -> `challenges(id) ON DELETE CASCADE`), `user_id` (`uuid`, FK -> `profiles(id) ON DELETE CASCADE`), `linked_goal_id` (`uuid`, `NULLABLE`, FK -> `goals(id) ON DELETE SET NULL`), `status` (`varchar(20)`, check `IN ('active','completed','abandoned')`), `completed_step_ids` (`jsonb`, default `'[]'`), `reflection_notes` (`text`, default `''`), `joined_at`, `completed_at` (`timestamptz`), `updated_at`.
- **Constraints:** `UNIQUE (user_id, challenge_id)` (or allow re-joining via status transition / partial unique on `status = 'active'`). Recommended: partial unique `(user_id, challenge_id) WHERE status = 'active'` so full history of past completions is preserved!

### 2.8 `public.skills` & `public.goal_skills`
- **`skills`:** `id` (`uuid`, PK), `user_id` (`uuid`, FK -> `profiles(id) ON DELETE CASCADE`), `name` (`varchar(80)`, `NOT NULL`), `category` (`varchar(40)`), `proficiency` (`varchar(24)`, check `IN ('exploring','practicing','proficient','advanced')`), `created_at`, `updated_at`.
  - Unique index `(user_id, lower(btrim(name)))`.
- **`goal_skills`:** `goal_id` (`uuid`, FK -> `goals(id) ON DELETE CASCADE`), `skill_id` (`uuid`, FK -> `skills(id) ON DELETE CASCADE`), `user_id` (`uuid`, FK -> `profiles(id) ON DELETE CASCADE`), `created_at`. `PRIMARY KEY (goal_id, skill_id)`.

### 2.9 `public.contributions`
- **Columns:** `id` (`uuid`, PK), `user_id` (`uuid`, FK -> `profiles(id) ON DELETE CASCADE`), `goal_id` (`uuid`, `NULLABLE`, FK -> `goals(id) ON DELETE SET NULL`), `skill_id` (`uuid`, `NULLABLE`, FK -> `skills(id) ON DELETE SET NULL`), `title` (`varchar(160)`, check `>= 3`), `description` (`text`, default `''`), `category` (`varchar(40)`), `impact_summary` (`text`, default `''`), `evidence_url` (`varchar(2048)`, `NULLABLE`), `occurred_on` (`date`, `NOT NULL`, default `CURRENT_DATE`), `created_at`, `updated_at`.
- **Indexes:** `(user_id, occurred_on DESC)`, `(goal_id)`.

### 2.10 `public.journal_entries`
- **Columns:** `id` (`uuid`, PK), `user_id` (`uuid`, FK -> `profiles(id) ON DELETE CASCADE`), `goal_id` (`uuid`, `NULLABLE`, FK -> `goals(id) ON DELETE SET NULL`), `entry_type` (`varchar(20)`, check `IN ('daily','weekly','milestone','lesson')`), `title` (`varchar(160)`, check `>= 2`), `content` (`text`, `NOT NULL`), `challenges_faced` (`text`, default `''`), `lessons_learned` (`text`, default `''`), `wins` (`text`, default `''`), `entry_date` (`date`, `NOT NULL`, default `CURRENT_DATE`), `created_at`, `updated_at`.
- **Indexes:** `(user_id, entry_date DESC)`, `(user_id, goal_id)`.

### 2.11 `public.activity_records`
- **Columns:** `id` (`uuid`, PK), `user_id` (`uuid`, FK -> `profiles(id) ON DELETE CASCADE`), `event_type` (`varchar(40)`, `NOT NULL` — e.g. `goal_created`, `plan_generated`, `task_completed`, `contribution_logged`, `journal_created`, `challenge_completed`), `entity_type` (`varchar(30)`, `NOT NULL`), `entity_id` (`uuid`, `NULLABLE`), `goal_id` (`uuid`, `NULLABLE`, FK -> `goals(id) ON DELETE SET NULL`), `summary` (`varchar(240)`, `NOT NULL`), `metadata` (`jsonb`, default `'{}'`), `occurred_at` (`timestamptz`, `NOT NULL`, default `now()`).
- **Indexes:** `(user_id, occurred_at DESC)`.

---

## 3. Versioned SQL Migration Strategy (Alembic)

1. **Zero Runtime DDL:** Startup `Base.metadata.create_all()` and `migrate_existing_schema()` from Ascend 1.0 are **permanently retired**.
2. **Alembic Layout:**
   - `0001_initial_core_tables.py`: Creates `profiles`, `goals`, `plan_revisions`, `milestones`, `tasks`, `activity_records` + constraints + indexes + `updated_at` trigger function.
   - `0002_rls_policies.py`: Enables RLS and creates explicit policies on all tables.
   - `0003_engagement_modules.py`: Creates `challenges`, `challenge_participants`, `skills`, `goal_skills`, `contributions`, `journal_entries` + RLS policies.
  - `0004_profile_onboarding_fields.py`: Adds `learning_interests`, `growth_objectives`, and `onboarding_step` to `profiles`.
3. **Rollback Discipline:** Every migration defines both `upgrade()` and `downgrade()` tested against a clean Postgres container/Supabase branch before applying to production.
