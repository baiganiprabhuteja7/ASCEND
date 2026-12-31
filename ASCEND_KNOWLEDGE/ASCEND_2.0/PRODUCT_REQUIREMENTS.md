# ASCEND 2.0 — Product Requirements Document (PRD)

> **Status:** Draft v1.0 — Pending User Approval
> **Baseline Reference:** Reconciled from Ascend 1.0 (`ASCEND_KNOWLEDGE/MASTER_CONTEXT.md` et al.) and the Ascend 2.0 Master Development Prompt.

---

## 1. Product Identity & Vision

- **Product Name:** **Ascend**
- **Tagline:** *Turn Goals Into Growth.*
- **Category:** Personal Growth, Goal Management, Productivity, and Skill Development Platform.
- **Vision:** Help individuals turn personal ambitions into structured goals, rule-based actionable roadmaps, capacity-aware scheduled tasks, honest measurable progress, private skill/impact portfolios, and reflective growth journals—in a calm, focused, distraction-free workspace.
- **Strict Non-AI Mandate:** Ascend 2.0 is a 100% deterministic, rule-based full-stack web application. No generative AI, LLMs, ML models, chatbots, or AI provider dependencies are permitted.

---

## 2. Reconciliation of Ascend 1.0 vs. Ascend 2.0

| Domain | Ascend 1.0 State | Ascend 2.0 Requirement | Status |
| --- | --- | --- | --- |
| **Auth & Onboarding** | Custom Argon2 + `ascend_session` cookie; no email verification or password reset | Supabase Auth: signup, login, logout, email verification, forgot/reset password, onboarding profile & preferences | **Approved Direction** (Auth flow details pending) |
| **Dashboard** | Basic 6 stat cards + next 4 tasks + top 3 goals | Personalized welcome, active goals, today's tasks, weekly objectives, upcoming deadlines, overall progress, recent activity, weekly time allocation, quick actions | **Approved Scope** |
| **Goals** | Flat card grid, no search/filter, no goal detail page, no priority/category | Categories, priorities, search/filter, archive, dedicated Goal Detail Workspace, learning style/constraints, skill level, deadline, weekly hours | **Approved Scope** |
| **Planning Engine** | 5 regex templates + greedy week scheduler; leftover AI UI/config copy | Pure deterministic Python planning engine: rule-based + manual roadmaps, milestone ordering, dependencies, conflict detection, non-destructive regeneration; zero AI copy | **Approved Scope** |
| **Tasks** | Basic toggle, title + single date edit; manual tasks couldn't pick milestone or duration | Priorities, descriptions, scheduled vs due dates, duration, completion criteria, overdue management, rescheduling, daily/weekly views, search/filter | **Approved Scope** |
| **Calendar & Planner** | Absent (dates shown only as text badges) | Daily agenda, weekly calendar, monthly overview, capacity vs allocated time visualization, overdue surfacing, rescheduling | **Approved Scope** |
| **Progress & Analytics** | Basic counts & completion % | Goal/milestone/task stats, weekly activity, time allocation, estimated vs actual effort, historical trends (100% DB-backed) | **Approved Scope** |
| **Challenges** | Hardcoded 3 demo cards, volatile React state | Persistent curated challenges (`Learn`, `Make`, `Connect`), join/track/complete, history, optional goal linking | **Approved Scope** |
| **Skills & Portfolio** | Contributions-only (missing description/delete in UI) | Full Skills tracking (goal-linked + acquired), completed projects, achievements, full Contributions CRUD with categories, descriptions & evidence URLs | **Approved Scope** |
| **Growth Journal** | Absent | Daily/weekly reflections, lessons learned, challenges faced, achievements, goal-linked journal entries & history | **Approved Scope** |
| **Account Settings** | Absent (only logout button) | Profile, password, dark/light theme preference, learning preferences, weekly availability, privacy, account deletion | **Approved Scope** |
| **Tech Stack** | React 19 + Vite + plain CSS + FastAPI + SQLite | Next.js + React + TypeScript + Native CSS/CSS Modules + Python/FastAPI + PostgreSQL/Supabase + Vercel | **Approved Stack** |

---

## 3. Target User Personas & Roles

1. **Primary Persona — Self-Directed Learner / Builder:** Wants to learn a practical skill or execute a personal/community project within realistic weekly hours alongside work or study.
2. **Primary Persona — Community & Impact Contributor:** Wants to connect personal skill growth to tangible real-world outcomes (volunteering, open-source, local initiatives) and keep a private record of evidence and reflections.
3. **System Access Roles:**
   - **Anonymous Visitor:** Public landing/marketing pages and authentication entry points (`/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`).
   - **Authenticated Member:** Full access strictly scoped to their own `user_id` data plus read access to curated public/system challenges.
   - **Content/Challenge Curator *(Pending Decision)*:** Challenges are curated records in PostgreSQL; seeded/managed via versioned database seeds or migrations unless an internal admin interface is explicitly requested later.

---

## 4. MVP Scope vs. Post-MVP (Phase Separation)

To ensure clean delivery without placeholder buttons or half-built features, requirements are cleanly partitioned:

### MVP Release (Phases 5–8 Core + Essential Settings)
- **Authentication & Onboarding:** Signup, login, logout, email verification, forgot/reset password, initial onboarding (availability, skill/learning defaults), private workspace isolation via RLS + JWT verification.
- **Dashboard (Core):** Welcome header, active goals summary, today's tasks, upcoming deadlines, overall real progress, weekly time allocation bar, quick actions.
- **Goals & Goal Detail Workspace:** Full CRUD + archive, category, priority, skill level, deadline, weekly hours, learning preferences/constraints, search & filter, dedicated `/goals/[goalId]` workspace.
- **Deterministic Planning Engine (v1):** Rule-based roadmap generation (expanded domain rule packs + generic structural builder), manual roadmap/milestone creation, task decomposition with dependencies/order, weekly capacity scheduling, conflict detection, non-destructive regeneration (preserving completed & manual tasks).
- **Task Management:** Full CRUD + archive, priorities, descriptions, scheduled date + due date, estimated minutes, completion criteria, overdue detection, rescheduling, daily/weekly views, search & filter.
- **Calendar & Weekly Planner (MVP):** Daily agenda + Weekly calendar + available vs allocated capacity meter + rescheduling.
- **Account Settings (Core):** Profile edit, password change, dark/light theme toggle, default availability & learning preferences, account deletion.

### Full Ascend 2.0 Release (Phases 9–10)
- **Calendar Monthly Overview** + drag/quick-reschedule interactions.
- **Progress & Analytics (Extended):** Estimated vs actual duration tracking (`actual_minutes`), weekly activity streaks/counts, historical completion trends (optional Pandas/NumPy aggregation for multi-week trend series).
- **Curated Challenges:** Persistent `Learn`, `Make`, `Connect` challenges with join, milestone/step progress, completion history, and link-to-goal workflow.
- **Skills & Impact Portfolio:** Normalized `skills` + `goal_skills`, completed projects/achievements view, full `contributions` CRUD (including `description`, category, `evidence_url`, optional file/image evidence via Supabase Storage if approved, goal/skill linkage).
- **Growth Journal:** Daily/weekly structured reflection entries linked optionally to goals, searchable journal history.

---

## 5. Non-Functional Requirements

1. **Performance:** First Contentful Paint < 1.5s on landing/dashboard; API p95 latency < 250ms for standard CRUD; zero N+1 query patterns.
2. **Security:** Zero client-exposed secrets; PostgreSQL RLS enforced on every user table; server-side Pydantic validation; CSRF/XSS/SQLi protections; rate limiting on auth and expensive endpoints.
3. **Accessibility:** WCAG 2.1 AA contrast in both **dark** and **light** themes, full keyboard navigation, semantic landmarks, `prefers-reduced-motion` support.
4. **Honesty & Data Integrity:** Zero fabricated metrics, zero disabled/dead UI buttons, zero AI terminology or remnants.

---

## 6. Pending Product Decisions (Awaiting User Approval)

1. **MVP vs Full Single-Launch:** Should Phase 12 production launch target **MVP first** (Auth, Dashboard, Goals, Deterministic Planner, Tasks, Weekly Calendar, Settings) followed by Phase 9 modules, or launch **all 11 modules (A–K)** together in v2.0?
2. **Supabase Storage Scope:** Confirm which uploads (if any) require Supabase Storage in v2.0 (e.g., user avatar, contribution evidence attachments, or none for MVP using URLs only).
3. **Challenges Authoring:** Confirm that curated challenges (`Learn`, `Make`, `Connect`) will be database-seeded via migrations rather than requiring a separate Admin CMS UI in v2.0.
4. **Estimated vs Actual Time Input:** Confirm prompting users for optional `actual_minutes` when marking a task complete (without blocking one-click completion).
5. **Email Verification Enforcement:** Should unverified users be blocked from entering the workspace until email verification completes, or allowed a grace banner? *(Recommended: Require verification before first workspace login, standard Supabase Auth behavior.)*
