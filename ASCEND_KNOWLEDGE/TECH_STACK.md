# ASCEND — Technology Stack & Dependencies

---

## 1. Runtime & Toolchain Requirements

- **Python:** 3.11+ (`README.md`, `backend/README.md`)
- **Node.js:** 20.19+ or 22.12+ (Vite 8 requirement, `README.md`)
- **Package Managers:** `pip` (backend), `npm` (frontend)
- **Operating System Observed:** Windows (PowerShell run instructions in README)

---

## 2. Backend Stack (`backend/requirements.txt`)

| Package | Version Spec | Purpose in ASCEND | Usage Status |
| --- | --- | --- | --- |
| `fastapi` | `>=0.115,<1.0` | Web API framework, routing, OpenAPI, DI | Active |
| `uvicorn[standard]` | `>=0.34,<1.0` | ASGI server | Active (runtime) |
| `sqlalchemy` | `>=2.0,<3.0` | ORM (`DeclarativeBase`, `Mapped`) & SQL engine | Active |
| `pydantic-settings` | `>=2.7,<3.0` | `.env` and env var configuration loading | Active |
| `email-validator` | `>=2.2,<3.0` | `pydantic.EmailStr` validation | Active |
| `pwdlib[argon2]` | `>=0.2.1,<1.0` | Argon2 password hashing & verification | Active |
| `python-dotenv` | `>=1.0,<2.0` | `.env` support | Installed dependency |
| `psycopg[binary]` | `>=3.2,<4.0` | PostgreSQL driver (for optional Postgres/Supabase `DATABASE_URL`) | Optional DB target |
| `httpx` | `>=0.28,<1.0` | HTTP client | **Unused in `app/`** (leftover from removed LLM client; unused import in `test_api.py`) |
| `pytest` | `>=8.3,<9.0` | Backend test runner (`TestClient` + in-memory SQLite) | Dev / Test |

---

## 3. Frontend Stack (`frontend/package.json`)

| Package | Version Spec | Type | Purpose in ASCEND |
| --- | --- | --- | --- |
| `react` | `^19.2.8` | Runtime | UI component library |
| `react-dom` | `^19.2.8` | Runtime | DOM rendering (`createRoot`) |
| `react-router-dom` | `^7.18.4` | Runtime | Client-side routing (`BrowserRouter`, `Routes`, `Outlet`, `Navigate`) |
| `vite` | `^8.3.0` | Dev/Build | Dev server & Rollup/Rolldown bundler (`vite build` verified passing) |
| `@vitejs/plugin-react` | `^6.1.1` | Dev/Build | React JSX transform & Fast Refresh |
| `oxlint` | `^1.81.0` | Dev/Lint | Linter (`react` + `oxc` plugins; `npm run lint` verified passing with 0 warnings/errors) |
| `@types/react` | `^19.2.18` | Dev | React type definitions (JS project, editor support) |
| `@types/react-dom` | `^19.2.7` | Dev | React DOM type definitions |

### Notable Frontend Absences
- **No UI component library** (all modals/forms/cards/icons are custom React + CSS + inline SVGs).
- **No CSS preprocessor or Tailwind** (plain CSS in `index.css` and `App.css`).
- **No frontend test runner** (no Vitest, Jest, Playwright, or Testing Library).
- **No TypeScript** (pure `.js` / `.jsx`).

---

## 4. Database & Configuration Stack

- **Default Database:** SQLite 3 (`backend/data/skills_to_impact.db`) with `PRAGMA foreign_keys=ON`.
- **Supported Alternate Database:** PostgreSQL via `psycopg` (`DATABASE_URL=postgresql+psycopg://...`).
- **Configuration Keys (`backend/app/config.py`):**
  - `DATABASE_URL` (default `sqlite:///./data/skills_to_impact.db`)
  - `CORS_ORIGINS` (default `http://localhost:5173,http://127.0.0.1:5173`)
  - `AUTH_COOKIE_SECURE` (default `false`)
  - `AUTH_COOKIE_SAMESITE` (default `lax`)
  - `AUTH_SESSION_DAYS` (default `14`)
- **Frontend Environment (`frontend/.env.example`):**
  - `VITE_API_BASE_URL` (default `http://localhost:8000`)

---

## 5. Third-Party Integrations

- **Active Runtime Integrations:** **None.**
- **Dormant / Documented Optional Targets:**
  - PostgreSQL / Supabase (`backend/README.md` documents connection string format; `psycopg` included).
  - Gemini OpenAI-compatible endpoint (`LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/` in `backend/.env.example`, not wired into code).
