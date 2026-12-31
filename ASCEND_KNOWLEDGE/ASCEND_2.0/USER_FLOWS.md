# ASCEND 2.0 — End-to-End User Flows

> **Status:** Draft v1.0 — Pending User Approval

---

## Flow 1: Registration, Verification & Onboarding
1. Visitor opens `/` -> clicks **Get started** -> `/signup`.
2. Submits `full_name`, `email`, `password` (>=12 chars, complexity rules), `confirm_password`.
3. Supabase Auth creates user and sends verification email -> UI routes to `/verify-email` with resend option.
4. User clicks verification link -> `/api/auth/callback` exchanges code -> sets `HttpOnly` SSR session cookies.
5. `middleware.ts` checks `profiles.onboarding_completed`:
   - If `false` -> redirects to `/onboarding` (3-step or single calm form: weekly hours, skill baseline, learning style, timezone, theme) -> `POST /api/v1/profile/onboarding` -> redirects to `/dashboard`.
   - If `true` -> `/dashboard`.

## Flow 2: Password Recovery
1. User clicks **Forgot password?** on `/login` -> `/forgot-password`.
2. Enters email -> Supabase sends recovery email (UI always shows uniform neutral confirmation so email existence is not leaked).
3. User clicks email link -> `/api/auth/callback` -> `/reset-password` -> sets new password -> redirects to `/login` or `/dashboard`.

## Flow 3: Goal Creation -> Rule-Based Roadmap Generation -> Conflict Handling
1. User clicks **New Goal** from `/dashboard` or `/goals`.
2. Fills `title`, `category`, `priority`, `skill_level`, `target_date`, `weekly_available_hours`, `learning_preferences`, `learning_constraints`, optional initial `skills`.
3. Submits -> `POST /api/v1/goals` (`201`) -> redirects to `/goals/[goalId]`.
4. Inside Goal Workspace -> clicks **Generate Roadmap** (or **Create Milestone Manually**).
5. **Pre-Flight Preview / Generation:**
   - Backend deterministic engine builds ordered milestones + tasks and runs `scheduler.py`.
   - **If capacity conflict detected (`422`):** UI displays structured conflict dialog (e.g., *"This roadmap needs 4.5h/week across 2 weeks, but only 3h/week is available before Apr 30. Increase weekly hours, extend target date to May 14, or generate a reduced 2-hour scope."*).
   - **If valid (`200`):** Renders milestones, scheduled dates, durations, completion criteria, and `Plan Revision v1` badge.

## Flow 4: Non-Destructive Plan Regeneration
1. User completes 2 generated tasks, adds 1 manual task (`origin = 'manual'`), and adjusts goal `weekly_available_hours` or `target_date`.
2. Clicks **Regenerate Roadmap** -> confirmation dialog explains:
   *"Unfinished rule-generated tasks will be archived. Completed tasks and manually created tasks will be preserved, and new tasks will schedule around them."*
3. User confirms -> `POST /api/v1/goals/{goalId}/plan/generate` (`confirm_replace: true`).
4. Backend creates `PlanRevision v2`, soft-archives unfinished generated tasks, preserves completed/manual tasks, and schedules replacement tasks around preserved minutes.
5. UI refreshes `/goals/[goalId]` cleanly showing new milestones + preserved tasks under their milestones or `"Preserved & Manual Actions"`.

## Flow 5: Daily Execution, Overdue Recovery & Weekly Planning
1. User opens `/dashboard` or `/planner` (Weekly view).
2. Sees **Today's Tasks**, **Overdue Tasks** alert, and **Weekly Capacity Bar** (e.g. `4h 30m / 6h 00m allocated`).
3. **Reschedule Overdue Task:** Opens overdue item -> clicks **Move to Today** or **Find Next Open Slot** -> `POST /api/v1/tasks/{id}/reschedule` -> checks weekly capacity & dependency constraints -> updates calendar in place.
4. **Complete Task:** Checks task box -> marks `completed` (optional quick popover to record `actual_minutes` without forcing extra clicks) -> logs `activity_records` -> updates Dashboard, Goal %, and Progress Analytics.

## Flow 6: Curated Challenge -> Goal Link -> Portfolio & Journal
1. User browses `/challenges` (`Learn` / `Make` / `Connect`) -> clicks **Join Challenge** -> `POST /api/v1/challenges/{id}/join` (persisted).
2. Optionally links challenge to an existing Goal or promotes it to a new Goal.
3. Checks off challenge steps over time -> marks complete -> record moves to **Challenge History**.
4. Logs real-world outcome in `/portfolio` (`Contributions` + `Skills` proficiency update) and writes a reflection in `/journal` linked to the goal.
