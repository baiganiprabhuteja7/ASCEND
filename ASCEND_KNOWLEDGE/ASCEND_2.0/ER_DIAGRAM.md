# ASCEND 2.0 — Entity Relationship Diagram (ERD)

> **Status:** Draft v1.0 — Pending User Approval
> **Scope:** 12 normalized PostgreSQL tables + `auth.users` managed by Supabase Auth.

---

```mermaid
erDiagram
    AUTH_USERS ||--|| profiles : "1:1 (CASCADE)"
    profiles ||--o{ goals : "owns (CASCADE)"
    profiles ||--o{ skills : "owns (CASCADE)"
    profiles ||--o{ contributions : "owns (CASCADE)"
    profiles ||--o{ journal_entries : "writes (CASCADE)"
    profiles ||--o{ challenge_participants : "joins (CASCADE)"
    profiles ||--o{ activity_records : "logs (CASCADE)"

    goals ||--o{ plan_revisions : "versioned by (CASCADE)"
    goals ||--o{ milestones : "contains (CASCADE)"
    goals ||--o{ tasks : "contains (CASCADE)"
    goals ||--o{ goal_skills : "develops (CASCADE)"
    goals ||--o{ contributions : "inspires (SET NULL)"
    goals ||--o{ journal_entries : "reflected in (SET NULL)"
    goals ||--o{ challenge_participants : "linked from (SET NULL)"
    goals ||--o{ activity_records : "tracks (SET NULL)"

    plan_revisions ||--o{ milestones : "groups (SET NULL)"
    plan_revisions ||--o{ tasks : "schedules (SET NULL)"
    milestones ||--o{ tasks : "organizes (SET NULL)"
    tasks ||--o{ tasks : "depends_on (SET NULL)"

    skills ||--o{ goal_skills : "linked via (CASCADE)"
    skills ||--o{ contributions : "evidenced by (SET NULL)"

    challenges ||--o{ challenge_participants : "tracked by (CASCADE)"

    profiles {
        uuid id PK
        varchar full_name
        varchar email
        varchar timezone
        varchar theme
        smallint default_weekly_hours
        varchar default_skill_level
        varchar preferred_learning_style
        jsonb learning_interests
        text growth_objectives
        text default_constraints
        varchar capacity_mode
        smallint onboarding_step
        boolean onboarding_completed
        timestamptz created_at
        timestamptz updated_at
    }

    goals {
        uuid id PK
        uuid user_id FK
        varchar title
        text description
        varchar category
        varchar priority
        varchar status
        varchar skill_level
        date target_date
        smallint weekly_available_hours
        varchar learning_preferences
        text learning_constraints
        timestamptz archived_at
        timestamptz created_at
        timestamptz updated_at
    }

    plan_revisions {
        uuid id PK
        uuid goal_id FK
        uuid user_id FK
        integer version
        varchar mode
        boolean is_active
        smallint weekly_hours_snapshot
        date target_date_snapshot
        varchar rule_pack_key
        text summary
        timestamptz created_at
    }

    milestones {
        uuid id PK
        uuid goal_id FK
        uuid user_id FK
        uuid plan_revision_id FK
        varchar title
        text description
        integer sequence
        date target_date
        varchar origin
        boolean is_archived
        timestamptz archived_at
        timestamptz created_at
        timestamptz updated_at
    }

    tasks {
        uuid id PK
        uuid goal_id FK
        uuid user_id FK
        uuid milestone_id FK
        uuid plan_revision_id FK
        uuid depends_on_task_id FK
        varchar title
        text description
        varchar priority
        varchar status
        varchar origin
        date scheduled_date
        date due_date
        integer estimated_minutes
        integer actual_minutes
        text completion_criteria
        timestamptz completed_at
        timestamptz archived_at
        timestamptz created_at
        timestamptz updated_at
    }

    challenges {
        uuid id PK
        varchar slug UK
        varchar category
        varchar title
        text description
        varchar difficulty
        smallint duration_days
        jsonb steps
        boolean is_active
        timestamptz created_at
    }

    challenge_participants {
        uuid id PK
        uuid challenge_id FK
        uuid user_id FK
        uuid linked_goal_id FK
        varchar status
        jsonb completed_step_ids
        text reflection_notes
        timestamptz joined_at
        timestamptz completed_at
        timestamptz updated_at
    }

    skills {
        uuid id PK
        uuid user_id FK
        varchar name
        varchar category
        varchar proficiency
        timestamptz created_at
        timestamptz updated_at
    }

    goal_skills {
        uuid goal_id PK_FK
        uuid skill_id PK_FK
        uuid user_id FK
        timestamptz created_at
    }

    contributions {
        uuid id PK
        uuid user_id FK
        uuid goal_id FK
        uuid skill_id FK
        varchar title
        text description
        varchar category
        text impact_summary
        varchar evidence_url
        date occurred_on
        timestamptz created_at
        timestamptz updated_at
    }

    journal_entries {
        uuid id PK
        uuid user_id FK
        uuid goal_id FK
        varchar entry_type
        varchar title
        text content
        text challenges_faced
        text lessons_learned
        text wins
        date entry_date
        timestamptz created_at
        timestamptz updated_at
    }

    activity_records {
        uuid id PK
        uuid user_id FK
        varchar event_type
        varchar entity_type
        uuid entity_id
        uuid goal_id FK
        varchar summary
        jsonb metadata
        timestamptz occurred_at
    }
```
