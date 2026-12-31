# ASCEND 2.0 — Acceptance Criteria

> **Status:** Draft v1.0 — Pending User Approval

---

## Release Gate Checklist

Every Ascend 2.0 module is accepted **only** when all criteria below pass:

1. **Strict Non-AI Compliance:** Zero AI/LLM packages, API keys, endpoints, or UI copy anywhere in frontend, backend, or config.
2. **Authentication & Privacy:**
   - Signup requires email verification; forgot/reset password works end-to-end.
   - Sessions use `HttpOnly` SSR cookies; zero tokens stored in `localStorage`.
   - PostgreSQL RLS is enabled on all 12 tables and verified via cross-user tests (`404` on foreign access).
3. **Goals & Deterministic Planning:**
   - Goals support search, filtering, categories, priorities, archival, and dedicated `/goals/[goalId]` workspace.
   - Rule-based Python engine generates ordered milestones and scheduled tasks respecting `weekly_available_hours`, `target_date`, and task dependencies, with explicit conflict reporting.
   - Regenerating a plan preserves 100% of completed and manually added tasks and records a new `plan_revisions` entry.
4. **Tasks & Calendar:**
   - Tasks support priorities, descriptions, scheduled vs due dates, duration, completion criteria, overdue queue, and rescheduling.
   - Planner renders Daily, Weekly, and Monthly views with real-time capacity vs allocated time bars.
5. **Analytics, Challenges, Portfolio & Journal:**
   - Every dashboard and analytics metric matches raw SQL totals from persisted DB rows.
   - Challenges persist participation, step progress, completion history, and optional goal links.
   - Portfolio manages skills, goal-skill links, and full contributions CRUD (including descriptions and evidence URLs).
   - Growth Journal creates, edits, filters, and deletes dated reflections linked optionally to goals.
6. **UI/UX & Quality:**
   - Both Dark and Light themes render cleanly across mobile (`375px`), tablet (`768px`), and desktop (`1280px+`) using pure CSS & CSS Modules (no Tailwind/shadcn).
   - Zero non-functional buttons, zero console errors, zero N+1 query cascades, and passing CI test suite.
