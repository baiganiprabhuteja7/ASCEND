# ASCEND — System Architecture (Frontend & Backend)

---

## 1. High-Level Architecture Overview

ASCEND is a **decoupled client-server web application** structured as a two-package repository (`frontend/` and `backend/`):

```
┌───────────────────────────────────────────┐
│        Browser (React 19 + Vite 8)        │
│  - React Router v7 SPA                    │
│  - Local component state (no store)       │
│  - fetch() w/ credentials: 'include'      │
└─────────────────────┬─────────────────────┘
                      │ HTTP/JSON + HttpOnly Cookie (ascend_session)
                      │ CORS + Origin check on mutating methods
                      ▼
┌───────────────────────────────────────────┐
│        FastAPI Backend (Python 3.11+)     │
│  - CORSMiddleware + Origin Middleware     │
│  - Pydantic v2 Schemas                    │
│  - Cookie Auth + SHA-256 Session Lookup   │
│  - Deterministic Plan Generator Service   │
│  - SQLAlchemy 2.0 ORM (sync Session)      │
└─────────────────────┬─────────────────────┘
                      │ SQLAlchemy Engine
                      ▼
┌───────────────────────────────────────────┐
│  SQLite (backend/data/skills_to_impact.db)│
│  (Configurable to PostgreSQL via env)     │
└───────────────────────────────────────────┘
```

---

## 2. Frontend Architecture (`frontend/`)

### 2.1 Entry & Routing (`src/main.jsx`, `src/App.jsx`)
- **Router:** `BrowserRouter` wrapping `App`.
- **Root State Management:** `App` holds the sole global state (`user`, `authLoading`, `authError`, `authAttempt`). There is **no** React Context, Redux, Zustand, or React Query/SWR cache.
- **Route Protection:** `<Route element={authenticatedApp}>` renders `AuthenticatedApp`, which wraps child `<Outlet />` routes in `AppShell`. Unauthenticated requests redirect via `<Navigate to="/login" replace />`.

### 2.2 Component Hierarchy
- **Layout:** `AppShell.jsx` — Fixed 256px desktop sidebar (`#08080b`), responsive slide-over mobile drawer (`<=760px`) with Escape-key and backdrop dismissal, sticky 66px topbar with breadcrumb and user initial avatar, content container (`max-width: 1280px`), and footer.
- **Presentational / Reusable Components:**
  - `Brand.jsx` — SVG trend-arrow logo + `"ASCEND"` + `"Turn Goals Into Growth."`.
  - `Icon.jsx` — Hand-authored inline SVG sprite map (`home`, `target`, `plan`, `sparkles`, `heart`, `chart`, `arrow`, `plus`, `check`, `clock`, `calendar`, `menu`, `leaf`, `bolt`).
  - `PageHeading.jsx` — Eyebrow, `h1`, description, optional right-aligned action slot.
  - `ProgressRing.jsx` — SVG circular progress indicator (`strokeDasharray` / `strokeDashoffset`).
  - `TaskRow.jsx` — Task checkbox, title, `goalTitle · milestone · duration`, `"Done when:"` completion criteria, scheduled date badge, and inline edit form (`title`, single date input updating both `deadline` and `scheduled_date`).

### 2.3 Page Data-Fetching Pattern
Each page manages its own `isLoading`, `error`, and domain state independently using `useEffect` with a boolean cancellation flag (`let isCurrent = true`) to guard against unmounted state updates:
- `DashboardPage.jsx`: `Promise.all([getGoals(), getTasks(), getProgress()])`. Re-fetches all three after any task toggle.
- `GoalsPage.jsx`: `getGoals()` followed by `Promise.all(goals.map(g => getTasks(g.id)))` (N+1 fetch pattern). Re-fetches all after create, edit, or delete; patches local state in-place for quick status dropdown changes.
- `ActionPlanPage.jsx`: `getGoals()` followed by `Promise.all(goals.map(g => getGoalPlan(g.id)))` (N+1 fetch pattern). Re-fetches all goals and plans after plan generation or any task create/toggle/edit/delete.
- `ContributionsPage.jsx`: `getContributions()` on mount; prepends newly created contribution locally.
- `ProgressPage.jsx`: `getProgress()` on mount.
- `ChallengesPage.jsx`: Zero API calls; local static array + `useState([])`.

### 2.4 API Client (`src/services/api.js`)
- Base URL: `import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'`.
- Timeout: `10_000` ms via `AbortController` combined with any caller `options.signal`.
- Credentials: Always sends `credentials: 'include'` for `HttpOnly` cookie auth.
- Error Normalization: Parses FastAPI `detail` (both string errors and Pydantic validation error arrays `detail.map(item => item.msg)`), handles network failures (`TypeError` -> status `0`), timeouts, cancellations, and synthetic route-404 hints.

### 2.5 CSS Architecture (`src/index.css`, `src/App.css`)
- **Verified Architectural Artifact:** `App.css` (909 lines) contains **two sequential theme definitions**:
  1. **Lines 1–448 (Legacy Theme):** Deep navy `#0b1020` / `#0e1426` palette, smaller typography (`9px–14px`), sticky top mobile nav, and CSS-drawn `.banner-art` illustration.
  2. **Lines 450–909 (`/* ASCEND design system */`):** Overrides earlier selectors with a `#050505` / `#101014` zinc-and-violet (`#8b5cf6`) theme, larger typography, slide-over mobile drawer, and `.banner-art { display: none; }`.
- **Unused Assets:** `src/assets/hero.png`, `public/icons.svg`, and `public/favicon.svg` exist on disk but are not imported or linked anywhere in `index.html` or `src/`.

---

## 3. Backend Architecture (`backend/app/`)

### 3.1 Application Lifecycle & Middleware (`main.py`)
- **Lifespan:** Runs `create_db_and_tables()` on startup (`Base.metadata.create_all` + `migrate_existing_schema`).
- **CORS:** `CORSMiddleware` configured with `allow_origins=settings.allowed_origins`, `allow_credentials=True`, `allow_methods=["*"]`, `allow_headers=["*"]`.
- **CSRF / Origin Guard (`validate_request_origin`):** HTTP middleware inspecting `request.headers.get("origin")` on `POST`, `PUT`, `PATCH`, `DELETE`. If `Origin` is present and not in `settings.allowed_origins`, returns `403 {"detail": "Untrusted request origin"}`.

### 3.2 Layered Structure
- **`config.py`:** `pydantic-settings` `BaseSettings` reading `backend/.env` (resolved relative to `backend/` regardless of working directory) with `extra="ignore"`. Cached via `@lru_cache`.
- **`database.py`:** Builds SQLAlchemy `Engine` (auto-creates SQLite parent directories, enables `PRAGMA foreign_keys=ON` on SQLite connections, uses `StaticPool` for `:memory:` tests). Provides `SessionLocal` (`autoflush=False, expire_on_commit=False`) and `get_db()` generator dependency.
- **`models.py`:** Declarative SQLAlchemy 2.0 mapped classes (`User`, `UserSession`, `Goal`, `Milestone`, `Task`, `Contribution`) using string UUID4 primary keys (`String(36)`) and UTC `DateTime(timezone=True)` timestamps.
- **`schemas.py`:** Pydantic v2 request/response schemas with strict field constraints, custom validators, and `ORMModel` (`from_attributes=True`).
- **`auth.py`:** Password hashing (Argon2), SHA-256 session token digesting, cookie management (`ascend_session`), `get_current_user`, and `get_owned_goal` dependencies.
- **`routes/`:** Thin FastAPI `APIRouter` modules per resource (`auth`, `goals`, `tasks`, `challenges`, `contributions`, `progress`).
- **`services/plan_generation.py`:** Pure Python deterministic domain-aware planner (`build_fallback_draft`) and weekly capacity scheduler (`schedule_draft`, `build_scheduled_plan`).
- **`challenges.py`:** Static `DEMO_CHALLENGES` list.
