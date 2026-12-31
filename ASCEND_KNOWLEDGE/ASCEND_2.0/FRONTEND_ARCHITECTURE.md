# ASCEND 2.0 — Frontend Architecture

> **Status:** Draft v1.0 — Pending User Approval
> **Stack:** Next.js (App Router), React, TypeScript, HTML5, Native CSS + CSS Modules.
> **Strictly Excluded:** Tailwind CSS, shadcn/ui, CSS-in-JS runtime libraries, AI SDKs.

---

## 1. Directory Structure (`frontend/`)

```text
frontend/
├── .env.example                   # NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, BACKEND_API_URL (server-only)
├── next.config.ts
├── package.json
├── tsconfig.json
└── src/
    ├── middleware.ts              # Auth session refresh & protected route guard
    ├── app/
    │   ├── layout.tsx             # Root HTML, fonts, ThemeProvider, metadata
    │   ├── page.tsx               # Public landing page (/)
    │   ├── (auth)/
    │   │   ├── layout.tsx         # Calm split auth shell
    │   │   ├── login/page.tsx
    │   │   ├── signup/page.tsx
    │   │   ├── forgot-password/page.tsx
    │   │   ├── reset-password/page.tsx
    │   │   └── verify-email/page.tsx
    │   ├── (workspace)/           # Protected AppShell layout
    │   │   ├── layout.tsx         # Sidebar + Topbar + Mobile Drawer + Theme Toggle
    │   │   ├── onboarding/page.tsx
    │   │   ├── dashboard/page.tsx
    │   │   ├── goals/
    │   │   │   ├── page.tsx       # Goals list, search, filters, create modal/drawer
    │   │   │   └── [goalId]/page.tsx  # Dedicated Goal Workspace (Overview, Plan, Tasks, Skills, Impact, Journal)
    │   │   ├── tasks/page.tsx     # Daily/Weekly/Overdue/All task views
    │   │   ├── planner/page.tsx   # Daily, Weekly, Monthly calendar & capacity planner
    │   │   ├── progress/page.tsx  # Analytics & historical trends
    │   │   ├── challenges/page.tsx
    │   │   ├── portfolio/page.tsx # Skills, projects, achievements & contributions
    │   │   ├── journal/page.tsx   # Growth journal timeline & editor
    │   │   └── settings/page.tsx  # Profile, preferences, password, privacy, account deletion
    │   └── api/
    │       ├── auth/callback/route.ts # Supabase PKCE / email verification code exchange
    │       └── v1/[...path]/route.ts  # BFF proxy attaching verified session JWT to FastAPI
    ├── styles/
    │   ├── reset.css              # Minimal CSS reset & focus defaults
    │   ├── tokens.css             # Design tokens (dark & light theme custom properties)
    │   └── globals.css            # Typography, layout primitives, reduced-motion rules
    ├── components/
    │   ├── ui/                    # Primitives (Button, Input, Select, Textarea, Card, Dialog, Dropdown, Badge, Table, EmptyState, Skeleton, ErrorBanner, ProgressBar, ProgressRing)
    │   ├── layout/                # AppShell, Sidebar, Topbar, Brand, ThemeToggle
    │   └── domain/                # GoalCard, GoalForm, MilestoneList, TaskRow, TaskForm, CapacityBar, CalendarGrid, ActivityFeed, ChallengeCard, ContributionCard, JournalEntryCard
    ├── lib/
    │   ├── supabase/              # client.ts (browser auth ops), server.ts (SSR cookie client), middleware.ts
    │   ├── api/                   # Typed fetch wrapper + resource API clients (goals, tasks, planner, analytics, etc.)
    │   └── utils/                 # Date formatting (local-safe, no stale UTC module constants), duration formatting, validation helpers
    └── types/                     # Strict TypeScript interfaces matching FastAPI OpenAPI contracts
```

---

## 2. State & Data Architecture

1. **Server vs. Client Boundaries:**
   - `layout.tsx` and route shells verify session state on the server via `@supabase/ssr` before rendering protected workspaces (preventing unauthenticated UI flash).
   - Interactive workspace pages fetch typed JSON from `/api/v1/*` with deterministic loading, error, and optimistic/verified mutation states.
2. **No N+1 Waterfall Fetching:**
   - Dashboard calls a single `GET /api/v1/dashboard/summary` endpoint.
   - `/goals` returns goals with embedded summary counts (`task_count`, `completed_task_count`, `next_milestone`) in one list query.
   - `/goals/[goalId]` fetches `GET /api/v1/goals/{goalId}/workspace` (or parallel typed endpoints for that single goal).
3. **Theme Management (`dark` / `light`):**
   - Controlled via `data-theme="dark" | "light"` on `<html>`, initialized from user preference / `localStorage` without flash-of-unstyled-theme (FOUT), and persisted to `profiles.theme` via `PATCH /api/v1/settings/profile`.

---

## 3. Proposed Supporting Frontend Dependencies (Pending Approval)

| Package | Necessity Justification |
| --- | --- |
| `@supabase/supabase-js` | Official Supabase client for Auth actions (signup, login, password reset, verification) |
| `@supabase/ssr` | Official Next.js App Router cookie-based session helper (`HttpOnly` SSR auth) |
| `lucide-react` *(Optional — Alternative: custom inline SVG system)* | Clean, accessible tree-shakeable icon set (avoids bloated hand-coded SVG duplication while adding zero CSS framework) |
| `vitest`, `@testing-library/react` *(Dev only)* | Unit and component testing for forms, planner helpers, and accessibility |
| `@playwright/test` *(Dev only)* | End-to-end verification of critical user journeys |
