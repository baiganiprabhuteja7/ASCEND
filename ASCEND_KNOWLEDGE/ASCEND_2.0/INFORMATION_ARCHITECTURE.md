# ASCEND 2.0 — Information Architecture & Route Map

> **Status:** Draft v1.0 — Pending User Approval

---

## 1. Site & Application Route Hierarchy

```text
Ascend 2.0
├── Public Marketing & Auth Routes
│   ├── /                      Landing Page (calm editorial value prop, theme toggle, Sign in / Get started)
│   ├── /login                 Sign In
│   ├── /signup                Create Account
│   ├── /verify-email          Email Verification Prompt / Status
│   ├── /forgot-password       Password Recovery Request
│   └── /reset-password        Set New Password
│
└── Authenticated Workspace ((workspace) AppShell)
    ├── /onboarding            First-Time Setup (Timezone, Weekly Hours, Skill Level, Learning Style, Theme)
    ├── /dashboard             Overview (Today's tasks, Overdue count, Weekly capacity, Active goals, Deadlines, Recent activity)
    ├── /goals                 Goals Directory (Search, Status/Category/Priority filters, Create Goal, Cards/List view)
    │   └── /goals/[goalId]    Dedicated Goal Workspace
    │                          ├── Tab 1: Roadmap & Milestones (Generate / Regenerate / Manual Milestones + Tasks)
    │                          ├── Tab 2: Tasks & Schedule (All goal tasks, dependencies, rescheduling)
    │                          └── Tab 3: Skills, Impact & Journal (Goal-linked skills, contributions, reflections)
    ├── /tasks                 Cross-Goal Task Views (Today, This Week, Overdue, All Backlog, Search & Filters)
    ├── /planner               Calendar & Capacity Planner (Day / Week / Month views + Available vs Allocated bar)
    ├── /progress              Progress & Analytics (Real DB stats, Est vs Actual effort, Weekly trends)
    ├── /challenges            Curated Challenges (Learn / Make / Connect, Active vs History, Link to Goal)
    ├── /portfolio             Skills & Impact Portfolio (Skills matrix, Completed projects, Contributions CRUD)
    ├── /journal               Growth Journal (Daily/Weekly reflections, Lessons learned, Search & Filter)
    └── /settings              Account Settings (Profile, Preferences, Theme, Password, Privacy & Deletion)
```

---

## 2. Primary Workspace Navigation Structure

Keeping the sidebar crisp, scannable, and grouped by mental model (inspired by Linear/Sunsama's calm hierarchy):

- **Core Focus:**
  - `Dashboard` (`/dashboard`)
  - `Planner` (`/planner`)
  - `Tasks` (`/tasks`) — optional live overdue badge count if > 0
- **Direction & Growth:**
  - `Goals` (`/goals`)
  - `Progress` (`/progress`)
- **Practice & Impact:**
  - `Challenges` (`/challenges`)
  - `Portfolio` (`/portfolio`)
  - `Journal` (`/journal`)
- **Footer / Account Zone:**
  - `Settings` (`/settings`)
  - Theme Quick-Toggle (`Dark` / `Light`)
  - User Profile Chip + `Log out`

### Navigation Fixes Over Ascend 1.0
- `Brand` logo routes to `/dashboard` **only** when authenticated, and to `/` when unauthenticated (resolving 1.0 Bug #1).
- Clicking any goal on `/dashboard` or `/goals` navigates directly to `/goals/[goalId]` instead of dumping the user on a stacked multi-goal `/action-plan` wall.
