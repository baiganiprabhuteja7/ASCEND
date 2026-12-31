# ASCEND 2.0 — System Architecture

> **Status:** Draft v1.0 — Pending User Approval
> **Non-AI Guarantee:** 100% deterministic application architecture; zero AI/LLM components.

---

## 1. Layered Architectural Separation

Ascend 2.0 enforces strict separation across seven architectural layers:

| Layer | Responsibility | Implementation Location |
| --- | --- | --- |
| **1. Presentation Layer** | UI rendering, theme tokens, CSS Modules, client interactivity, accessibility | `frontend/src/app/`, `frontend/src/components/`, `frontend/src/styles/` |
| **2. Application Layer** | Route orchestration, Server Components, BFF session proxy (`/api/v1/*`), FastAPI HTTP controllers | `frontend/src/app/api/`, `backend/app/api/v1/routers/` |
| **3. Business Logic Layer** | Deterministic roadmap generator, capacity scheduler, conflict detector, progress & analytics calculators | `backend/app/services/` |
| **4. Authentication Layer** | Supabase Auth flows (signup, email verify, recovery), HttpOnly cookie SSR session, FastAPI JWT JWKS verification | `frontend/src/lib/supabase/`, `backend/app/core/security.py` |
| **5. Validation & Security Layer** | Pydantic v2 strict input schemas, origin/CSRF checks, rate limiting, safe error mapping | `backend/app/schemas/`, `backend/app/core/middleware.py` |
| **6. Data Access Layer** | Repository classes encapsulating parameterized SQLAlchemy queries scoped by `user_id` | `backend/app/repositories/` |
| **7. Database Layer** | Normalized PostgreSQL schema, foreign keys, check constraints, indexes, Supabase RLS policies, Alembic migrations | `backend/alembic/`, Supabase PostgreSQL |

---

## 2. End-to-End Request & Auth Topology

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Browser (React / Next.js)                       │
│  - HTML5 + Native CSS Modules (Dark & Light Themes)                     │
│  - Calls same-origin /api/v1/* (no bearer tokens stored in JS/storage)  │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ HTTPS + HttpOnly Supabase Session Cookies
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                   Next.js App Router (Vercel Frontend)                  │
│  - Server Components & SSR Route Guard (middleware.ts)                  │
│  - Supabase Auth SSR (@supabase/ssr)                                    │
│  - BFF Route Handler (/api/v1/[...path]): validates session cookie,     │
│    attaches Authorization: Bearer <supabase_access_token>, forwards     │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ HTTPS + Verified Supabase JWT + Origin
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    FastAPI Internal REST API (Python)                   │
│  - Validates Supabase JWT (JWKS RS256/ES256 or HS256 per project)       │
│  - Pydantic v2 strict schemas + slowapi rate limits                     │
│  - Business Services (Deterministic Planner, Scheduler, Analytics)      │
│  - Repositories -> SQLAlchemy 2.0 + psycopg                             │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ TLS Postgres Connection
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      Supabase PostgreSQL + Auth + Storage               │
│  - auth.users (identity, verification, password reset)                  │
│  - public.* normalized tables with Row-Level Security (RLS)             │
│  - Optional Storage bucket (private user evidence, if approved)         │
└─────────────────────────────────────────────────────────────────────────┘
```

### Key Architectural Decisions & Rationale
1. **Why Next.js BFF Proxy (`/api/v1/*`) + Server-Only `@supabase/ssr` (`DEC-011`, Approved):**
   - Verified `@supabase/ssr` behavior: `createBrowserClient` requires non-`HttpOnly` cookies (`document.cookie`). By handling 100% of auth, token refresh, and API proxying on the Next.js server without `createBrowserClient`, session cookies stay strictly `HttpOnly`, `SameSite=Lax`, and inaccessible to browser JS.
   - Authenticated proxy responses set `Cache-Control: no-store, private` and enforce same-origin `Origin` validation on mutating requests.
2. **Defense-in-Depth Data Isolation (Application + Least-Privilege PostgreSQL RLS):**
   - Every backend repository query filters explicitly by `user_id == current_user.id`.
   - Every user-owned table enables `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` and FastAPI transactions switch to a `NOBYPASSRLS` role while setting `request.jwt.claim.sub` (`SET LOCAL`). Validating a JWT alone never bypasses the need for DB-level least-privilege role enforcement.
3. **Eliminating Ascend 1.0 Bottlenecks:**
   - Zero N+1 page loading: dedicated Goal Detail endpoints and combined dashboard summary endpoint (`GET /api/v1/dashboard/summary`).
   - Versioned Alembic migrations instead of runtime `ALTER TABLE`.
   - Explicit `plan_revisions` versioning for clean auditability.

---

## 3. Proposed Repository Structure

```text
project-ascend/
├── AGENTS.md
├── ASCEND_KNOWLEDGE/
│   ├── *.md                       # Preserved Ascend 1.0 historical audit
│   └── ASCEND_2.0/                # Living Ascend 2.0 specifications
├── frontend/                      # Next.js (App Router + TypeScript + CSS Modules)
├── backend/                       # FastAPI (Python 3.11+ + SQLAlchemy + Alembic)
└── vercel.json                    # Monorepo or per-app deployment config (pending decision)
```
