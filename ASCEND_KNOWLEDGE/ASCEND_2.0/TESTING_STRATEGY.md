# ASCEND 2.0 — Testing & Quality Assurance Strategy

> **Status:** Draft v1.0 — Pending User Approval

---

## 1. Testing Pyramid & Tooling

| Layer | Scope | Tooling | Target Coverage |
| --- | --- | --- | --- |
| **Backend Unit** | Deterministic planning engine, capacity scheduler, conflict detector, validators, analytics math | `pytest` | >= 95% on `services/` |
| **Backend Integration** | FastAPI endpoints, JWT auth validation, multi-tenant isolation (`404`), PostgreSQL constraints & **RLS policy enforcement**, Alembic upgrade/downgrade | `pytest` + `httpx` (`TestClient`) + test Postgres | 100% of API endpoints & RLS tables |
| **Frontend Unit / Component** | Date/duration utilities, form validation, `TaskRow`, `CapacityBar`, `CalendarGrid`, theme toggle, accessibility attributes | `vitest` + `@testing-library/react` | Core reusable components & utilities |
| **End-to-End (E2E)** | Signup/login flow, onboarding, goal creation -> roadmap generation -> conflict handling -> regeneration preservation -> task reschedule -> journal & portfolio | `@playwright/test` | Critical paths across Dark & Light themes |
| **Static Analysis** | TypeScript (`tsc --noEmit`), ESLint / Next lint, Python type/lint checks | `tsc`, `eslint`, `ruff` *(optional dev)* | Zero errors/warnings in CI |

---

## 2. Critical Test Scenarios (Mandatory Gates)

1. **Non-AI Verification:** Automated check ensuring zero AI SDK packages, LLM env vars, or AI branding strings exist in repo.
2. **Multi-Tenant & RLS Isolation:** Two separate user tokens (`User A`, `User B`) test every resource endpoint (`GET`, `PATCH`, `DELETE`, `POST` child attachment) and direct DB queries under `SET LOCAL ROLE authenticated` — verifying `User B` always receives `404` / 0 rows for `User A`'s records.
3. **Non-Destructive Regeneration:** Assert completed tasks and manual tasks survive `confirm_replace: true`, maintain `actual_minutes` and `completed_at`, are never duplicated, and occupy capacity in the newly scheduled plan.
4. **Scheduler Conflict Matrix:** Past deadlines, single task exceeding weekly hours, multi-week shortfall, and dependency ordering violations all return structured `422` conflicts without partial DB writes.
5. **Dual-Theme Accessibility:** Automated contrast & keyboard focus checks on both `[data-theme="dark"]` and `[data-theme="light"]`.
6. **Phase 6 Auth & Onboarding Matrix:** Registration, invalid input, duplicate account non-enumeration, email verification callback, valid/invalid login, password recovery/reset, session refresh/expiration, logout, protected-route redirect, profile initialization, resumable onboarding, cross-user `404`/RLS isolation, CSRF origin check, expired/tampered JWT rejection, and responsive auth layouts. Tests distinguish clearly between verified local runs and tests pending live Supabase credentials.
