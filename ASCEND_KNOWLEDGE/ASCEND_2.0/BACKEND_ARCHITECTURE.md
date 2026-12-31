# ASCEND 2.0 — Backend Architecture

> **Status:** Draft v1.0 — Pending User Approval
> **Stack:** Python 3.11+, FastAPI, SQLAlchemy 2.0, Pydantic v2, PostgreSQL (Supabase), Alembic.
> **Non-AI Guarantee:** Zero AI/LLM SDKs, models, or prompt layers.

---

## 1. Directory Structure (`backend/`)

```text
backend/
├── .env.example                   # DATABASE_URL, SUPABASE_URL, SUPABASE_JWKS_URL / JWT_SECRET, CORS_ORIGINS, RATE_LIMIT_ENABLED
├── alembic.ini
├── alembic/
│   ├── env.py
│   └── versions/                  # Versioned SQL migrations (tables, constraints, indexes, RLS policies, challenge seeds)
├── requirements.txt
└── app/
    ├── main.py                    # FastAPI app factory, lifespan, middleware, router mounting
    ├── core/
    │   ├── config.py              # Pydantic BaseSettings (fail-fast validation, zero AI keys)
    │   ├── database.py            # SQLAlchemy engine, SessionLocal, get_db + RLS session context helper
    │   ├── security.py            # Supabase JWT verification (JWKS / HS256), get_current_user dependency
    │   ├── rate_limit.py          # slowapi limiter configuration
    │   └── exceptions.py          # Uniform RFC-like JSON error handlers (no stack trace leaks)
    ├── models/                    # SQLAlchemy 2.0 ORM models (1 module per domain aggregate)
    │   ├── __init__.py
    │   ├── profile.py             # Profile (incl. user preferences)
    │   ├── goal.py                # Goal, Milestone, PlanRevision
    │   ├── task.py                # Task
    │   ├── challenge.py           # Challenge, ChallengeParticipant
    │   ├── portfolio.py           # Skill, GoalSkill, Contribution
    │   ├── journal.py             # JournalEntry
    │   └── activity.py            # ActivityRecord
    ├── schemas/                   # Pydantic v2 request/response DTOs with whitespace-stripping validators
    ├── repositories/              # Pure DB access layer (always scoped by user_id)
    ├── services/                  # Pure business logic (unit-testable without HTTP)
    │   ├── planning_engine.py     # Rule-based roadmap & milestone/task generator
    │   ├── scheduler.py           # Capacity-aware weekly slot packer & conflict detector
    │   ├── analytics_service.py   # Real DB-derived progress, time allocation, effort trends
    │   ├── goal_service.py        # Goal lifecycle, duplicate checks, non-destructive plan regeneration
    │   ├── task_service.py        # Task CRUD, overdue queries, rescheduling, activity logging
    │   └── portfolio_service.py   # Skills, contributions, challenges, journal orchestration
    └── api/
        └── v1/
            ├── router.py          # Aggregates all v1 routers under /api/v1
            └── routers/
                ├── health.py
                ├── profile.py     # Profile, onboarding, preferences, account deletion
                ├── dashboard.py   # Combined dashboard summary
                ├── goals.py       # Goal CRUD, workspace bundle, plan generate/regenerate/revisions
                ├── milestones.py  # Manual milestone CRUD & reordering
                ├── tasks.py       # Task CRUD, daily/weekly/overdue filters, bulk/quick reschedule
                ├── planner.py     # Calendar agenda/week/month & capacity allocation
                ├── analytics.py   # Progress & historical trends
                ├── challenges.py  # Curated catalog, join, step progress, complete, link to goal
                ├── portfolio.py   # Skills, goal-skills, contributions CRUD
                └── journal.py     # Growth journal CRUD & history
└── tests/
    ├── unit/                      # Pure tests for planning_engine, scheduler, analytics_service
    ├── integration/               # API + DB isolation, RLS, regeneration preservation, conflict detection
    └── conftest.py
```

---

## 2. Deterministic Planning & Scheduling Engine Design (`services/`)

Replacing Ascend 1.0's 5-regex prototype with a clean, extensible rule-based engine:

1. **Rule-Pack Registry (`planning_engine.py`):**
   - Structured Python rule packs keyed by goal `category` + normalized keyword matchers + `skill_level` tier (`beginner` | `intermediate` | `advanced`) + `learning_preferences` (`hands_on` | `reading` | `visual` | `guided` | `collaborative` | `mixed`).
   - Every rule pack generates deterministic, non-overlapping milestone phases (e.g., *Foundation & Environment*, *Core Practice & Application*, *Project & Verification*) and concrete tasks with `estimated_minutes`, `priority`, `completion_criteria`, and explicit intra-milestone/cross-milestone sequence dependencies (`depends_on_index`).
   - Handles any unrecognized topic cleanly via a structured domain-agnostic learning/execution blueprint incorporating the goal's title, skill level, constraints, and target outcome—with **zero** AI claims or fallback apologies.
2. **Capacity-Aware Scheduler & Conflict Detector (`scheduler.py`):**
   - Inputs: Draft milestones/tasks, `start_date` (in user's timezone), `target_date`, `weekly_available_hours * 60`, existing non-archived tasks' scheduled minutes (per-goal or cross-goal based on user setting), and `constraints` (e.g., preferred session length).
   - **Pre-Flight Conflict Checks:**
     - `target_date < start_date` -> `422` (`DEADLINE_IN_PAST`)
     - Any task `estimated_minutes > weekly_capacity` -> `422` (`TASK_EXCEEDS_WEEKLY_CAPACITY`)
     - Dependency cycle or impossible ordering -> `422` (`DEPENDENCY_CONFLICT`)
     - Total required minutes > remaining available minutes before `target_date` -> Returns structured conflict report (`required_minutes`, `available_minutes`, `shortfall_minutes`, suggested earliest feasible deadline or reduced scope options) instead of an opaque error.
   - **Slot Packing:** Accounts for `occupied_minutes` per week AND distributes tasks across distinct days within each week (`day_offset` based on `occupied + scheduled` minutes so new tasks don't collide on the same day as preserved tasks—fixing Ascend 1.0 Bug #13!).
3. **Non-Destructive Regeneration (`goal_service.py`):**
   - Creates a new `PlanRevision` (`version = max + 1`).
   - Preserves all `completed` tasks and all `origin = 'manual'` tasks.
   - Soft-archives (`archived_at = now()`) only incomplete `origin = 'rule_engine'` tasks and milestones with zero remaining preserved tasks.
   - Deduplicates newly generated tasks against preserved titles before scheduling.

---

## 3. Proposed Supporting Backend Dependencies (Pending Approval)

| Package | Necessity Justification |
| --- | --- |
| `fastapi` | Approved REST API framework |
| `uvicorn[standard]` | ASGI server for local dev and container/process execution |
| `sqlalchemy` (`>=2.0`) | Relational ORM & query builder |
| `alembic` | Versioned SQL schema & RLS policy migrations |
| `psycopg[binary]` | PostgreSQL database driver for Supabase Postgres |
| `pydantic`, `pydantic-settings` | Strict validation & environment configuration |
| `email-validator` | Email format validation |
| `pyjwt[crypto]` | Verify Supabase Auth JWT signatures via JWKS (RS256/ES256) |
| `httpx` | Fetch Supabase JWKS public keys + test client / Supabase Admin delete-user call |
| `slowapi` | Request rate limiting on sensitive endpoints |
| `pytest` *(Dev)* | Unit and integration testing |
| `numpy`, `pandas` *(Conditional — Phase 9 only if needed)* | Only added if multi-week cohort/time-series aggregation cannot stay clean in SQL + stdlib Python; `matplotlib` omitted from runtime web API unless server-side chart image export is explicitly requested |
