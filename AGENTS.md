---
description: Persistent architectural, product, and non-AI constraints for rebuilding ASCEND 2.0
---

# ASCEND 2.0 — Project Instructions

## 1. Primary Source of Truth

The `ASCEND_KNOWLEDGE/` directory is the authoritative specification for ASCEND:

- **`ASCEND_KNOWLEDGE/ASCEND_2.0/`** — Primary living specification for Ascend 2.0 (`PRODUCT_REQUIREMENTS.md`, `FEATURE_SPECIFICATIONS.md`, `SYSTEM_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `ER_DIAGRAM.md`, `API_SPECIFICATION.md`, `USER_FLOWS.md`, `INFORMATION_ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `FRONTEND_ARCHITECTURE.md`, `BACKEND_ARCHITECTURE.md`, `SECURITY_REQUIREMENTS.md`, `DEVELOPMENT_ROADMAP.md`, `TESTING_STRATEGY.md`, `DEPLOYMENT_STRATEGY.md`, `ACCEPTANCE_CRITERIA.md`, `DECISION_LOG.md`, `PROJECT_STATUS.md`).
- **`ASCEND_KNOWLEDGE/*.md`** — Preserved Ascend 1.0 audit documents (historical reference only; do not overwrite or delete).

## 2. Approved Technology Stack & Strict Exclusions

- **Frontend:** React.js, Next.js (App Router), TypeScript, HTML5, Native CSS + CSS Modules.
  - **Forbidden:** Tailwind CSS, shadcn/ui, CSS-in-JS UI frameworks, or unapproved UI component libraries.
- **Backend:** Python 3.11+, FastAPI, Internal REST APIs.
  - **Forbidden:** Prisma or unapproved backend frameworks.
- **Database & Auth:** PostgreSQL, Supabase, Supabase Auth, Supabase Storage (only where necessary).
- **Analytics:** Python (with NumPy, Pandas, Matplotlib **only when strictly necessary**; verify Vercel Python runtime uncompressed bundle limits—currently 500 MB standard / up to 5 GB Large Functions beta—and keep dependencies lean since Python packages are not tree-shaken).
- **Deployment & VCS:** Vercel, Git, GitHub.
- Do **not** install or introduce additional major libraries/services without explicit user approval via `DECISION_LOG.md`.

## 3. Strict Non-AI Policy (Zero Exceptions)

Ascend 2.0 is a deterministic, conventional full-stack web application. **Never** add or reference:
- AI/LLM integrations, ML models, chatbots, Gemini/OpenAI/Claude/external AI APIs, AI-generated roadmaps, embedded AI agents, or AI-related env vars/dependencies/UI copy.
- All roadmap generation, scheduling, conflict detection, and analytics MUST use deterministic Python rule-based algorithms and SQL queries.

## 4. Core Product, Security & Quality Invariants

1. **Strict Multi-Tenant Privacy:** Every user-owned table MUST enforce PostgreSQL Row-Level Security (`RLS` + `FORCE ROW LEVEL SECURITY` with least-privilege DB roles and transaction-local JWT claim context) AND server-side JWT `user_id` scoping. Cross-account resource lookups MUST return `404`.
2. **Non-Destructive Plan Regeneration:** Updating/regenerating a roadmap MUST require explicit confirmation when active actions exist, and MUST preserve all completed tasks and manually created tasks (`origin = 'manual'`).
3. **Honest Metrics:** All dashboard and analytics figures MUST be computed strictly from real persisted database records—never fabricated or approximated with fake data.
4. **No Placeholder UI:** Never ship non-functional buttons, dummy stats, or incomplete stubs presented as finished features.
5. **Security Hygiene:** Implement auth and token refresh strictly through server-side Next.js boundaries with `HttpOnly` cookies (never use `createBrowserClient` or `localStorage` for tokens), enforce CSRF origin checks and `Cache-Control: no-store` on authenticated responses, never expose service-role keys or DB credentials (`NEXT_PUBLIC_*` only for public Supabase URL/anon key), enforce input whitespace-trimming and URL scheme validation, and use versioned Alembic migrations (never runtime `ALTER TABLE`).

## 5. Documentation & Approval Gate

- **Living Documentation Sync:** Update `ASCEND_KNOWLEDGE/ASCEND_2.0/PROJECT_STATUS.md`, `DECISION_LOG.md`, and relevant architecture specs whenever product or technical decisions are approved or phases progress.
- **Branch Discipline:** Work on the `rebuild` branch; do not overwrite `main` or external/remote resources without explicit approval.
- **Current Phase Gate:** Phase 5 (Foundational Infrastructure) is authorized. Do **not** proceed to Phase 6 (Authentication & Onboarding), feature implementation, or production deployment until the user explicitly approves Phase 5 results.
