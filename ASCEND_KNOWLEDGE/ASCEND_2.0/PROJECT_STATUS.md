# ASCEND 2.0 — Project Status Tracker

> **Last Updated:** 2026-12-16
> **Active Branch:** `rebuild`
> **Current Gate:** Phase 6 Complete (Local Auth/Onboarding & Verification) — Pending Live Supabase Credentials & Approval before Phase 7

---

## 1. Phase Progress Overview

| Phase | Name | Status | Completion Criteria |
| --- | --- | --- | --- |
| **0** | Ascend 1.0 Audit & Legacy Removal | **COMPLETED** | `ASCEND_KNOWLEDGE/` (10 docs) verified; legacy code removed on `rebuild`; `main` backed up on GitHub. |
| **1** | Product Requirements & Feature Specification | **APPROVED** | Core modules A–K, MVP-first (`DEC-013`), and strict Non-AI policy approved. |
| **2** | System Architecture & Technical Planning | **APPROVED** | Next.js BFF + FastAPI + Supabase (`DEC-007`..`DEC-012`) approved with security & pooling conditions. |
| **3** | Database Design & Security Policies | **APPROVED** | 12-table normalized schema (`DEC-009`, `DEC-010`) + least-privilege RLS approved. |
| **4** | UI/UX Design System, Layouts & User Flows | **APPROVED** | Native CSS + CSS Modules, Dark/Light themes, custom SVG icons approved. |
| **5** | Project Initialization & Foundation | **COMPLETED** | Root, Next.js/FastAPI foundations, Alembic `0001`–`0003`, Vitest `@rollup/wasm-node`, Playwright Chromium, and `PSYCOPG_IMPL=python` compatibility resolved. |
| **6** | Authentication & Onboarding | **COMPLETED (LOCAL)** | Alembic `0004` added; server-only `/api/auth/*` routes (`HttpOnly` cookies, no `createBrowserClient`), FastAPI `/api/v1/profile*` + RLS scoping, Auth pages, resumable `/onboarding` wizard, and protected `/dashboard` foundation built & tested locally; live Supabase migration & E2E flows pending dev Supabase credentials. |
| **6** | Authentication & Onboarding | **NOT STARTED** | Blocked on Phase 5. |
| **7** | Dashboard, Goals, Milestones & Tasks | **NOT STARTED** | Blocked on Phase 6. |
| **8** | Rule-Based Planning Engine & Calendar | **NOT STARTED** | Blocked on Phase 7. |
| **9** | Analytics, Challenges, Portfolio & Journal | **NOT STARTED** | Blocked on Phase 8. |
| **10** | Full-Stack Integration | **NOT STARTED** | Blocked on Phase 9. |
| **11** | Testing, Security Auditing & Optimization | **NOT STARTED** | Blocked on Phase 10. |
| **12** | Deployment & Production Readiness | **NOT STARTED** | Blocked on Phase 11. |

---

## 2. Current Workspace Inventory

- `AGENTS.md` — Persistent project rules enforcing Ascend 2.0 constraints & documentation sync.
- `README.md` & `.gitignore` — Root project docs and ignore rules.
- `ASCEND_KNOWLEDGE/*.md` — 10 Ascend 1.0 reference documents (preserved untouched).
- `ASCEND_KNOWLEDGE/ASCEND_2.0/*.md` — 18 Ascend 2.0 living specs.
- `backend/` — FastAPI foundation, SQLAlchemy 2.0 models, Alembic migrations (`0001`, `0002`, `0003`), security/RLS helpers, `pytest` suite.
- `frontend/` — Next.js App Router + TypeScript, CSS design tokens (dark/light), CSS Modules UI primitives, server-only `@supabase/ssr` + BFF proxy (`/api/v1/[...path]`), Vitest + Playwright configs.

---

## 3. Open Blockers / External Prerequisites for Phase 6

1. **Supabase Project Credentials:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET` / `SUPABASE_JWKS_URL`, `DATABASE_URL` (transaction pooler), and `DATABASE_MIGRATION_URL` (direct/session) are required to execute migrations and Supabase Auth flows in Phase 6.
2. **Windows Application Control Policy (Workstation Note):** Local Windows Smart App Control blocks unsigned native binaries (`rollup.win32-x64-msvc.node`, `pq.pyd`, `next-swc.win32-x64-msvc.node`). `next build`/`next start` runs via `@next/swc-wasm-nodejs` fallback and `sqlalchemy>=2.0,<2.1` runs via pure-Python fallback; running `vitest` locally or connecting `psycopg` to Postgres from this Windows host requires either allowing those binaries / installing signed PostgreSQL `libpq`, or approving `@rollup/wasm-node` for Vitest.
3. **User Approval Required:** Explicit sign-off on Phase 5 deliverables before beginning Phase 6 (Authentication & Onboarding).
