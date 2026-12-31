# ASCEND 2.0 — Deployment Strategy & Vercel Evaluation

> **Status:** Draft v1.0 — Pending User Approval
> **Target Infrastructure:** Vercel (Deployment) + Supabase (PostgreSQL, Auth, optional Storage) + Git/GitHub (VCS).

---

## 1. Evaluation: Can Vercel Support Both Frontend & Backend?

**Short Answer:** **Yes—with important serverless constraints on the Python/FastAPI backend** that must be respected by design before writing code.

### 1.1 Frontend (Next.js App Router on Vercel)
- **Compatibility:** **Native / First-Class.**
- Supports SSR, Server Components, `/api/auth/callback`, `/api/v1/[...path]` BFF proxy, preview deployments per Git branch/PR, and automatic edge caching for static assets.
- **Limitations:** Standard serverless function execution timeout on Hobby tier (typically 10s–60s; adequate for API proxying since FastAPI responses target <300ms).

### 1.2 Backend (Python / FastAPI on Vercel Serverless)
Vercel supports Python ASGI apps (FastAPI) as Serverless Functions (`@vercel/python`). However, **five critical limitations** apply:

| Limitation | Impact on Ascend 2.0 | Architectural Mitigation |
| --- | --- | --- |
| **1. Uncompressed Bundle Limit: 500 MB Standard (5 GB Large Functions Beta)** | Official Vercel Python runtime docs specify a **500 MB** uncompressed bundle limit by default (historically 250 MB), with Fluid Compute Large Functions up to **5 GB** (`VERCEL_SUPPORT_LARGE_FUNCTIONS=1`, public beta). Python packages are **not tree-shaken**. | **Do NOT bundle `matplotlib`, `pandas`, or `numpy` unless strictly justified.** Implement analytics in PostgreSQL aggregation queries + Python stdlib to keep cold starts fast and bundle size minimal. Inspect builds with `vercel build` / `VERCEL_ANALYZE_BUILD_OUTPUT=1`. |
| **2. Cold Starts & Connection Pooling** | Serverless Python instances spin down when idle and open new DB connections on cold start, risking PostgreSQL `max_connections` exhaustion on Supabase. | Connect FastAPI runtime to **Supabase Transaction Pooler (PgBouncer, port 6543)** with `NullPool` and `prepare_threshold=None` (disabling automatic psycopg prepared statements). Use a separate direct/session-mode `DATABASE_MIGRATION_URL` exclusively for Alembic migrations. |
| **3. No In-Memory Stateful Rate Limiting** | In-memory rate-limiting counters reset across serverless instances and cold starts. | Defer `slowapi` in Phase 5; enforce Vercel Firewall/Edge throttling and revisit durable Postgres-backed rate limiting before production launch. |
| **4. No Long-Running Background Workers / Cron Daemons Inside FastAPI** | Cannot run background `asyncio` loops or local SQLite files (`skills_to_impact.db` is impossible on read-only/ephemeral Vercel FS). | All state lives in Supabase PostgreSQL; any scheduled jobs (if added later) use Vercel Cron hitting a protected API endpoint or Supabase `pg_cron`. |
| **5. Cross-Origin Cookie / Preview URL Complexity** | Two separate Vercel projects (`ascend-web.vercel.app` and `ascend-api.vercel.app`) require CORS updates for every preview branch URL. | **Recommended:** Either route `/api/v1/*` through the Next.js BFF proxy (setting `BACKEND_API_URL` server-side) OR host both Next.js and FastAPI under a single Vercel project rewrite configuration so browser traffic stays same-origin. |

---

## 2. Recommended Deployment Topology (Pending Approval)

### Option A (Recommended within Approved Stack): Single-Repo Dual-Target on Vercel + Supabase
- **Frontend Project (Vercel):** Deploys `frontend/` (Next.js). Exposes public URL and `/api/v1/[...path]` BFF proxy.
- **Backend Project (Vercel Python Serverless):** Deploys `backend/` (FastAPI, lean deps without `matplotlib`/`pandas`/`numpy`). Connected to Supabase Transaction Pooler URL.
- **Database & Auth (Supabase):** Separate `staging` and `production` Supabase projects (never share production DB with preview/dev).
- **Protected Backend Access:** FastAPI validates the Supabase user JWT on every protected endpoint and checks `Origin` / internal shared proxy header if BFF mode is enabled.

### Option B (Fallback Notice if Heavy Python Analytics Libraries Are Required)
- If you later require `pandas`, `numpy`, and `matplotlib` at runtime on the backend and standard 500 MB limits are exceeded, either opt into Vercel **Large Functions** (`VERCEL_SUPPORT_LARGE_FUNCTIONS=1`, up to 5 GB, public beta) after benchmarking cold-start latency, or request approval for a dedicated container host.

---

## 3. Environment & CI/CD Workflow

1. **Branches:** `main` (production), `rebuild` -> integration branch -> PRs to `main` after Phase 12 approval.
2. **Environment Separation:** Local Dev -> Preview/Staging (Supabase Dev/Staging) -> Production (Supabase Production).
3. **Database Migrations:** Alembic migrations run as an explicit CI/CD release step (never auto-`ALTER TABLE` inside FastAPI app startup).
4. **Secrets Management:** All secrets (`SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `SUPABASE_JWT_SECRET`) stored strictly in Vercel Encrypted Environment Variables (server-side only; never prefixed with `NEXT_PUBLIC_`).
