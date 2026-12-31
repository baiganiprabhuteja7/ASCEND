# ASCEND 2.0 — Phased Development Roadmap

> **Status:** Draft v1.0 — Pending User Approval
> **Phase Grouping:** Phases 1–4 (Planning & Spec, current) -> Phases 5–8 (MVP Core Build) -> Phase 9 (Extended Growth Modules) -> Phases 10–12 (Integration, QA, Production).

---

## 1. Phase Dependency Graph

```text
[Phases 1-4: Specs & Design] (Current Gate)
        │ (User Approval Required)
        ▼
[Phase 5: Repo, Next.js, FastAPI, Supabase & Alembic Foundation]
        │
        ▼
[Phase 6: Supabase Auth, SSR Sessions, Onboarding & Profile Settings]
        │
        ▼
[Phase 7: Dashboard (Core), Goals Workspace, Milestones & Task CRUD]
        │
        ▼
[Phase 8: Deterministic Python Planning Engine & Calendar/Weekly Planner]  <── MVP COMPLETE
        │
        ▼
[Phase 9: Extended Analytics, Challenges, Skills/Portfolio & Growth Journal]
        │
        ▼
[Phase 10: Full-Stack Integration & Cross-Module Polish]
        │
        ▼
[Phase 11: Comprehensive Testing, Security Audit & Performance Tuning]
        │
        ▼
[Phase 12: Vercel + Supabase Staging/Prod Deployment & Verification]
```

---

## 2. Detailed Phase Breakdown & Completion Criteria

### Phases 1–4: Planning, Architecture, Database & Design System *(Current)*
- **Deliverables:** All 18 documents in `ASCEND_KNOWLEDGE/ASCEND_2.0/` + updated `AGENTS.md`.
- **Exit Criteria:** User explicitly approves product scope, supporting dependencies, schema, and design direction.

### Phase 5: Project Initialization & Foundational Infrastructure *(MVP — COMPLETED)*
- **Depends on:** Approval of Phases 1–4 + `DEC-007`..`DEC-013` (Approved).
- **Scope:** Root `.gitignore`, `README.md`, `frontend/` (Next.js + TS + CSS tokens + CSS Modules + BFF proxy + custom SVG icons + Vitest + Playwright), `backend/` (FastAPI + SQLAlchemy + Alembic + JWKS security + least-privilege RLS context), Alembic migrations (`0001`, `0002`, `0003`), `/api/v1/health` end-to-end check.
- **Exit Criteria:** Conditionally approved; Phase 6 resolves `@rollup/wasm-node`, Playwright Chromium install, and `psycopg` pure-Python Windows compatibility.

### Phase 6: Authentication & Onboarding *(MVP — IN PROGRESS)*
- **Depends on:** Phase 5.
- **Scope:** Resolve Phase 5 tooling checks; Alembic `0004_profile_onboarding_fields`; server-only Next.js `/api/auth/*` routes (signup, login, logout, forgot/reset password, email verification callback, session refresh); FastAPI `/api/v1/profile` & `/api/v1/profile/onboarding`; Auth UI (`/signup`, `/login`, `/verify-email`, `/forgot-password`, `/reset-password`), resumable `/onboarding`, and protected `/dashboard` foundation.
- **Exit Criteria:** Unauthenticated routes redirect cleanly; server-only `HttpOnly` auth cookies enforce token isolation; onboarding persists across refreshes; tests verify auth, validation, CSRF, JWT rejection, and responsive UI.

### Phase 7: Dashboard, Goals, Milestones & Task Management *(MVP)*
- **Depends on:** Phase 6.
- **Scope:** Goals CRUD + search/filter/archive, dedicated `/goals/[goalId]` workspace, manual Milestones CRUD, Tasks CRUD (priorities, descriptions, scheduled/due dates, completion criteria, overdue detection), Dashboard core summary.
- **Exit Criteria:** All CRUD operations persist under RLS isolation; zero N+1 fetches; `404` returned on cross-user lookups.

### Phase 8: Rule-Based Planning Engine & Calendar *(MVP Milestone)*
- **Depends on:** Phase 7.
- **Scope:** Deterministic Python rule-pack planner + capacity scheduler + conflict detector, non-destructive plan regeneration (`plan_revisions`), Daily/Weekly/Monthly Planner (`/planner`), capacity bar, task rescheduling (`next_available_slot`).
- **Exit Criteria:** Unit tests verify 100% deterministic planning, zero capacity overflows, dependency ordering, and strict preservation of completed & manual tasks across regenerations.

### Phase 9: Analytics, Challenges, Skills, Portfolio & Journal *(Full 2.0)*
- **Depends on:** Phase 8.
- **Scope:** Extended Progress & Analytics (est vs actual effort, weekly trends), Alembic `0003` migration + challenge seed, Curated Challenges (`Learn`/`Make`/`Connect` + persistent participation + goal linking), Skills & Impact Portfolio (`skills`, `goal_skills`, full `contributions` CRUD), Growth Journal (`/journal`).
- **Exit Criteria:** All 11 product modules operational end-to-end with zero placeholder buttons and 100% DB-derived stats.

### Phase 10: Full-Stack Integration
- **Depends on:** Phase 9.
- **Scope:** Cross-module deep links (Dashboard -> Goal Workspace -> Planner -> Journal/Portfolio), unified empty/loading/error states, `activity_records` consistency across all mutations.
- **Exit Criteria:** Complete user journeys execute seamlessly with zero console errors or orphaned states.

### Phase 11: Testing, Security Auditing & Performance Optimization
- **Depends on:** Phase 10.
- **Scope:** Full backend unit + integration test suite, frontend Vitest + Playwright E2E suite, RLS cross-tenant penetration tests, WCAG 2.1 AA audit in both themes, bundle & SQL query profiling.
- **Exit Criteria:** 100% tests pass, zero critical/high security findings, Vercel Python runtime bundle size verified within official limits (500 MB standard / Large Functions if needed).

### Phase 12: Deployment & Production Readiness
- **Depends on:** Phase 11.
- **Scope:** Supabase Production migrations, Vercel deployment (Frontend + Backend), encrypted env configuration, post-deploy smoke tests, monitoring/health checks.
- **Exit Criteria:** Production URL live on HTTPS, all smoke tests pass, `PROJECT_STATUS.md` marked complete.
