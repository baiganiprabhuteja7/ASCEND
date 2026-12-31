# ASCEND — Project Vision, Purpose, and Objectives

> **Document Status:** Audit of existing codebase (`project ascend`). All claims distinguish verified codebase evidence from historical context or architectural inference.

---

## 1. Executive Summary & Identity

- **Platform Name:** **ASCEND** (also internally named **"Skills to Impact API"** in `backend/app/main.py` and persisted in `backend/data/skills_to_impact.db`).
- **Tagline:** *"Turn Goals Into Growth."* (`frontend/index.html`, `frontend/src/components/Brand.jsx`, `frontend/src/pages/LandingPage.jsx`).
- **Core Thesis:** Bridge the gap between personal skill development and real-world community/personal impact by breaking broad intentions into realistic, time-bounded weekly actions.

---

## 2. Verified Purpose & Value Proposition

Based on the implemented UI copy, routes, models, and README documentation (`README.md`, `backend/README.md`, `frontend/src/pages/*.jsx`):

1. **Intentional Goal Setting:** Users define personal learning or impact goals anchored to their real constraints—current skill level, target deadline, weekly available hours, preferred learning style, and practical constraints (`Goal` model in `backend/app/models.py`, form in `frontend/src/pages/GoalsPage.jsx`).
2. **Manageable, Capacity-Aware Action Planning:** Goals are decomposed into ordered milestones and concrete tasks with estimated durations (`estimated_minutes`), scheduled dates (`scheduled_date`), and explicit completion criteria (`completion_criteria`) tailored to the user's weekly time budget (`backend/app/services/plan_generation.py`).
3. **Honest, Data-Driven Progress Tracking:** Progress metrics are calculated strictly from persisted goals and non-archived tasks in the database—explicitly rejecting synthetic/invented gamification stats (`backend/app/routes/progress.py`, disclaimer on `frontend/src/pages/ProgressPage.jsx`).
4. **Private Impact Journaling (Contributions):** Users can record real-world contributions (volunteering, sharing skills, community building) with optional evidence links in a private workspace (`backend/app/routes/contributions.py`, `frontend/src/pages/ContributionsPage.jsx`).
5. **Low-Pressure Exploration (Challenges):** Users can browse gentle starter prompts (currently demo-only) categorized under `LEARN`, `MAKE`, and `CONNECT` (`backend/app/challenges.py`, `frontend/src/pages/ChallengesPage.jsx`).

---

## 3. Design & Product Philosophy (Verified from UI & Code)

- **Human-Centered & Calm Tone:** Copy emphasizes steady, pressure-free growth (*"A more human kind of progress"*, *"Small steps, lasting change"*, *"At your own pace"*).
- **Privacy by Default:** Multi-tenant account isolation ensures goals, plans, tasks, and contributions are private to the owning user (`backend/app/auth.py`, `frontend/src/pages/AuthPage.jsx`, `frontend/src/pages/ContributionsPage.jsx`). Legacy unowned records (`user_id IS NULL`) are intentionally hidden rather than leaked to new signups (`backend/README.md`).
- **Transparency / Provenance:** The UI explicitly labels demo features (`DEMO CONTENT` badge on `ChallengesPage.jsx`), database-backed metrics (`progress-disclaimer` on `ProgressPage.jsx`), and plan generation origin (`plan-source-fallback` badge and provenance banner on `ActionPlanPage.jsx`).

---

## 4. Target Audience (Inferred from Domain & Content)

- **Inferred Primary Users:** Self-directed learners, career builders, and community-minded individuals who want structured weekly execution without overwhelming productivity clutter.
- **Evidence Supporting Inference:** Skill-level options range from `"Just getting started"` to `"Ready to deepen"`; learning constraints explicitly mention *"short weekday sessions, limited equipment, or accessibility needs"* (`GoalsPage.jsx`); default fallback domains target Python, JavaScript/full-stack web development, English conversation/reading, AI website building, and general community/personal goals (`plan_generation.py`).

---

## 5. Objectives for the Rebuild

Synthesized from the current state of the codebase:
1. **Preserve the Core Loop:** Account -> Goal Definition -> Scheduled Milestones & Tasks -> Task Execution & Manual Adaptation -> Real Progress & Contribution Logging.
2. **Resolve Architectural Drift:** Reconcile removed/half-wired AI planning (`backend/.env.example` vs `plan_generation.py`), disconnected demo Challenges (frontend hardcoded vs backend `/challenges`), and mismatched dual CSS layers (`frontend/src/App.css`).
3. **Harden Production Foundations:** Introduce proper database migrations (Alembic), pagination, rate limiting, test coverage for frontend & edge cases, and clean API contracts.
