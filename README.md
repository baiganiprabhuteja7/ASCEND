# ASCEND 2.0

**Turn Goals Into Growth.**

ASCEND is a personal growth, goal management, productivity, and skill development platform built as a conventional, deterministic full-stack web application.

## Architecture & Tech Stack

- **Frontend:** Next.js (App Router), React, TypeScript, HTML5, Native CSS + CSS Modules
- **Backend:** Python 3.11+, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2
- **Database & Auth:** PostgreSQL (Supabase), Supabase Auth, Row-Level Security (RLS)
- **Planning & Analytics:** 100% deterministic rule-based Python logic and SQL queries (strictly non-AI)
- **Deployment:** Vercel + GitHub

## Repository Layout

```text
├── AGENTS.md                 # Persistent engineering & non-AI constraints
├── ASCEND_KNOWLEDGE/         # Ascend 1.0 audit & Ascend 2.0 living specs
│   └── ASCEND_2.0/           # PRD, architecture, ERD, API, design system, roadmap
├── backend/                  # FastAPI API, SQLAlchemy models, Alembic migrations, pytest
└── frontend/                 # Next.js App Router, BFF proxy, CSS Modules, Vitest, Playwright
```

## Local Development (Phase 5 Foundation)

### 1. Backend

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Health check: <http://127.0.0.1:8000/api/v1/health>

### 2. Frontend

```powershell
cd frontend
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Frontend URL: <http://localhost:3000> (proxies `/api/v1/*` to `BACKEND_API_URL`, default `http://127.0.0.1:8000`).

### 3. Validation Commands

```powershell
# Backend tests
cd backend
.\.venv\Scripts\python.exe -m pytest

# Frontend typecheck, lint, unit tests, and build
cd frontend
npm run typecheck
npm run lint
npm run test
npm run build
```
