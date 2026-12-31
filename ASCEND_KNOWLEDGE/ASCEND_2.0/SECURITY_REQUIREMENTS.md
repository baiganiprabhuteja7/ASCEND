# ASCEND 2.0 — Security Requirements & Threat Controls

> **Status:** Draft v1.0 — Pending User Approval
> **Principle:** Security is built into every layer—auth, transport, API validation, database RLS, and CI hygiene.

---

## 1. Authentication & Session Security

1. **Supabase Auth Identity:**
   - Passwords hashed and managed by Supabase Auth (never stored in `public.profiles`).
   - Enforce minimum 12-character password policy with mixed character classes (uppercase, lowercase, digit, symbol) at both client UX and Supabase Auth / API boundaries.
   - **Email Verification:** Enabled for new signups (`email_confirm`).
   - **Password Recovery:** Standard time-limited, single-use Supabase recovery tokens via `/forgot-password` -> `/reset-password`.
2. **Session Handling (Verified Server-Only `@supabase/ssr` Strategy):**
   - **Important Verified Finding:** By default, `@supabase/ssr` does **not** set `httpOnly: true` because `createBrowserClient` needs `document.cookie` to maintain client-side sessions.
   - To guarantee that authentication tokens remain **strictly inaccessible to browser JavaScript**, Ascend 2.0 **bans `createBrowserClient`** and performs **all authentication and token refresh exclusively on the Next.js server** (Server Actions / Route Handlers / `middleware.ts`) using `createServerClient` with cookie options enforcing `httpOnly: true`, `secure: true` (in production HTTPS), `sameSite: 'lax'`, and `path: '/'`.
   - Browser JavaScript never persists or reads access/refresh tokens (`localStorage` and `sessionStorage` are forbidden for auth).
   - Authenticated API proxy responses and private SSR routes MUST include `Cache-Control: no-store, private` so tokens/user data are never cached by intermediaries or browsers.
   - Middleware (`src/middleware.ts`) refreshes sessions server-side and redirects unauthenticated requests from `(workspace)` routes to `/login`.
3. **Backend JWT Verification (FastAPI):**
   - FastAPI verifies the Supabase JWT signature, issuer (`iss`), audience (`aud = "authenticated"`), and expiration (`exp`) on every protected request via `get_current_user`.
   - Extracts verified `user_id` (`sub` UUID) strictly from the cryptographic token—never from client-supplied `user_id` query/body fields.

---

## 2. Authorization & Multi-Tenant Data Isolation

1. **Uniform Not-Found Policy:** Accessing, updating, or deleting a resource whose `user_id` does not match the authenticated user MUST return `404 Not Found` (not `403`), preventing cross-account UUID enumeration.
2. **PostgreSQL Row-Level Security (RLS):**
   - **Enabled (`ENABLE ROW LEVEL SECURITY`) on 100% of `public.*` tables.**
   - **User-owned tables (`profiles`, `goals`, `plan_revisions`, `milestones`, `tasks`, `skills`, `goal_skills`, `contributions`, `journal_entries`, `challenge_participants`, `activity_records`):**
     - `SELECT`, `INSERT`, `UPDATE`, `DELETE` policies enforce `auth.uid() = user_id` (and for `goal_skills`, verify ownership of both `goal_id` and `skill_id`).
   - **Curated catalog (`challenges`):**
     - `SELECT` allowed for authenticated users (`is_active = true`); `INSERT`/`UPDATE`/`DELETE` denied to normal users (managed exclusively by migrations / `service_role`).
3. **FastAPI RLS Context Propagation & Least-Privilege Role:**
   - **Critical Invariant:** Validating a Supabase JWT in Python does **not** by itself enforce PostgreSQL RLS—especially if SQLAlchemy connects as a table owner or `BYPASSRLS` role.
   - Therefore, FastAPI MUST connect as (or `SET LOCAL ROLE` to) a **least-privilege, `NOBYPASSRLS` PostgreSQL role** (`authenticated` on Supabase or `ascend_app` in local/test Postgres), with `FORCE ROW LEVEL SECURITY` enabled on all user tables.
   - Inside every authenticated DB transaction, `set_rls_context(db, user_id)` executes `SET LOCAL ROLE authenticated` (configurable via `DB_RLS_ROLE`) and `SELECT set_config('request.jwt.claim.sub', :uid, true)` alongside explicit `WHERE user_id = :uid` repository filtering.
   - **Migrations vs Runtime:** Alembic migrations run via a separate privileged `DATABASE_MIGRATION_URL` (direct/session mode), while runtime traffic uses the least-privilege pooler connection.

---

## 3. Input Validation, XSS, CSRF & SQL Injection Protections

1. **Server-Side Validation (Pydantic v2):**
   - Every string title/name field uses `BeforeValidator` / `field_validator` to **strip leading/trailing whitespace** before `min_length` checks (fixing Ascend 1.0's whitespace-only title bug).
   - Strict enum literals for `status`, `priority`, `theme`, `origin`, `category`, `entry_type`.
   - URL validation (`HttpUrl`) restricted to `http://` and `https://` schemes (`evidence_url` must never allow `javascript:` or `data:` URIs).
2. **SQL Injection Prevention:**
   - 100% parameterized SQLAlchemy 2.0 ORM / bound `text()` parameters. Zero string-interpolated SQL.
3. **XSS Prevention:**
   - React JSX auto-escapes all rendered text; `dangerouslySetInnerHTML` is forbidden across the frontend.
   - Content-Security-Policy (CSP), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: DENY` configured in `next.config.ts`.
4. **CSRF Prevention:**
   - Same-origin `/api/v1/*` BFF proxy + `SameSite=Lax` cookies + explicit `Origin` / `Host` validation on mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`).
5. **Rate Limiting:**
   - Auth endpoints (handled by Supabase Auth built-in rate limits) + FastAPI `slowapi` / edge throttling on `/plan/generate`, `/tasks/reschedule`, and account deletion endpoints.

---

## 4. Secrets, Storage & Error Handling

1. **Zero Secret Exposure:**
   - Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are exposed to the browser (both are designed to be public when RLS is properly enforced).
   - `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, and `SUPABASE_JWT_SECRET` are strictly server-side environment variables and **never** committed or prefixed with `NEXT_PUBLIC_`.
2. **Safe Error Responses:**
   - Production API responses return structured JSON (`{"error": {"code": "...", "message": "..."}}`) without SQL errors, file paths, or Python stack traces.
   - Auth error messages remain generic (`"Invalid email or password"`) to prevent email enumeration.
- `/api/auth/signup`, `/api/auth/forgot-password`, and `/api/auth/resend-verification` return uniform neutral responses so account existence is never leaked.
- `/api/auth/callback` strictly validates the `next` query parameter as a relative same-origin path (must start with `/` and never `//` or `\\`) to prevent open-redirect vulnerabilities.
3. **Account Deletion Hygiene:**
   - Deleting an account requires password/re-authentication confirmation, cascades deletion of all user records in PostgreSQL (plus Storage objects if Storage is enabled), and calls Supabase Admin `delete_user` server-side via `SUPABASE_SERVICE_ROLE_KEY` in a dedicated server-only route/service.
