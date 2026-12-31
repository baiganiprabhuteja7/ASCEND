# ASCEND 2.0 — Design System & UI Guidelines

> **Status:** Draft v1.0 — Pending User Approval
> **Technology:** Native CSS (`tokens.css`, `globals.css`) + CSS Modules (`*.module.css`). **Zero Tailwind, zero shadcn/ui, zero CSS-in-JS.**
> **Visual Direction:** Editorial minimalism & quiet craft (drawing structural clarity from Linear, Notion, and Sunsama—clean hairlines, disciplined spacing, restrained accent usage, zero neon gradients, zero glassmorphism blur clutter, zero oversized decorative orbs).

---

## 1. Brand Identity
- **Wordmark:** `ASCEND` in crisp geometric sans (`font-weight: 650`, `letter-spacing: 0.08em`), paired with a minimal geometric rising-step/chevron mark (`24x24` stroke SVG).
- **Tagline:** *Turn Goals Into Growth.*
- **Tone:** Calm, precise, respectful, grounded.

---

## 2. Dual-Theme Color Palette (`tokens.css`)

Implemented via `[data-theme="dark"]` and `[data-theme="light"]` CSS custom properties, meeting WCAG 2.1 AA contrast (`>= 4.5:1` body text, `>= 3:1` UI borders/icons):

| Token | Dark Theme | Light Theme | Usage |
| --- | --- | --- | --- |
| `--bg-canvas` | `#0C0D10` | `#FAFAFB` | App background |
| `--bg-sidebar` | `#101216` | `#F3F4F6` | Navigation rail |
| `--bg-surface` | `#15181E` | `#FFFFFF` | Cards, panels, tables |
| `--bg-surface-hover` | `#1C2028` | `#F8F9FA` | Interactive hover rows |
| `--bg-elevated` | `#1E222B` | `#FFFFFF` | Dialogs, dropdowns, popovers |
| `--border-subtle` | `#232732` | `#E5E7EB` | Hairline dividers |
| `--border-strong` | `#343A4A` | `#D1D5DB` | Inputs, focus boundaries |
| `--text-primary` | `#F3F4F6` | `#111827` | Headings, primary copy |
| `--text-secondary` | `#A1A7B5` | `#4B5563` | Subtitles, metadata |
| `--text-muted` | `#6E7585` | `#6B7280` | Captions, placeholders |
| `--accent-primary` | `#7C6CF6` | `#5B4CE6` | Primary CTAs, active indicators |
| `--accent-primary-hover` | `#8E80FA` | `#4A3BD6` | Hover state |
| `--accent-subtle` | `rgba(124, 108, 246, 0.12)` | `rgba(91, 76, 230, 0.08)` | Active nav pill, selected slot |
| `--status-success` | `#2EB88A` | `#15805D` | Completed, on-track |
| `--status-warning` | `#E5A93B` | `#B47409` | Tight capacity, due soon |
| `--status-danger` | `#E55B6E` | `#C8233B` | Overdue, conflict, destructive |

---

## 3. Typography & Spacing Systems

- **Font Stack:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (loaded via `next/font/google` for zero layout shift) + `'JetBrains Mono', ui-monospace, monospace` for durations, dates, and numeric ratios (`tabular-nums`).
- **Type Scale:**
  - `--text-xs`: `12px` (`1.4` line-height) — badges, table headers, timestamps
  - `--text-sm`: `13px` (`1.5`) — secondary labels, meta rows
  - `--text-base`: `14px` (`1.6`) — body copy, task titles, form inputs
  - `--text-lg`: `16px` (`1.4`) — card headings, section titles
  - `--text-xl`: `20px` (`1.3`) — workspace subheadings
  - `--text-2xl`: `26px` (`1.2`, `-0.02em`) — page titles
  - `--text-display`: `clamp(34px, 4.5vw, 52px)` (`1.08`, `-0.03em`) — landing headline
- **Spacing Scale (4px base):** `4, 8, 12, 16, 20, 24, 32, 40, 48, 64px` (`--space-1` through `--space-16`).
- **Border Radius System:** `--radius-sm: 6px` (badges, checkboxes), `--radius-md: 8px` (inputs, buttons, nav items), `--radius-lg: 12px` (cards, panels), `--radius-xl: 16px` (dialogs), `--radius-full: 9999px` (pills, avatars).

---

## 4. Layout Grid & Navigation Shell

- **Desktop Workspace (`>= 1024px`):** `240px` fixed sidebar + fluid main pane (`max-width: 1200px` centered, `padding: 32px 40px`), `56px` sticky header with breadcrumb + global quick-add/theme actions.
- **Grid System:** 12-column responsive CSS Grid (`gap: 16px` / `20px`). Dashboard KPI strip uses `repeat(auto-fit, minmax(200px, 1fr))`.

---

## 5. Component Specifications

1. **Buttons:** `36px` standard height (`42px` large), clear variants (`primary`, `secondary`, `ghost`, `danger`), explicit `disabled` and `loading` (inline spinner + label) states.
2. **Inputs & Forms:** `40px` height, `1px solid var(--border-strong)`, clear visible `<label>`, helper text, inline field-level error (`aria-describedby`), invalid border `--status-danger`.
3. **Cards:** Flat `1px solid var(--border-subtle)`, `var(--bg-surface)`, `20px` padding; subtle border highlight on hover for clickable cards (no heavy drop shadows).
4. **Tables:** Clean horizontal hairlines, sticky header for long task/portfolio lists, `tabular-nums` alignment, keyboard-focusable row actions.
5. **Dialogs & Confirmation Modals:** Native `<dialog>` or accessible ARIA modal (`role="dialog"`, `aria-modal="true"`, focus trap, `Escape` close, backdrop click close) — replaces all `window.confirm()` calls from Ascend 1.0!
6. **Dropdowns & Selectors:** Keyboard-navigable menu (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`), clear checkmark for active filter/sort.
7. **Calendar Components:**
   - **Weekly Grid:** 7 equal columns (`Mon–Sun`), today highlight border, task chips showing priority dot + duration + completion checkbox, daily total minutes footer.
   - **Capacity Bar:** Segmented horizontal bar (`allocated / available` with warning state at >85% and danger state at >100%).
8. **Progress Indicators:** Linear hairline progress bars (`6px` height) and crisp `ProgressRing` (`stroke-width: 4`, `tabular-nums` center label).
9. **Empty, Loading & Error States:**
   - **Loading:** Structural skeleton placeholders matching card/row geometry (no jarring layout jump).
   - **Empty:** Calm icon, 1-line explanation, 1 primary action button.
   - **Error:** Inline dismissible/retryable banner with human-readable message and `Retry` button (`role="alert"`).

---

## 6. Responsive Breakpoints, Accessibility & Motion

- **Breakpoints:**
  - `<= 640px` (Mobile): Single-column grids, slide-over sidebar drawer, compact header, full-width modal sheets.
  - `641px–1023px` (Tablet): Collapsible/compact sidebar (`208px` or drawer), 2-column card grids.
  - `>= 1024px` (Desktop): Full persistent sidebar + multi-column workspace grids.
- **Accessibility:** Semantic HTML landmarks (`nav`, `main`, `header`, `aside`), `:focus-visible` 2px `--accent-primary` ring with 2px offset, `aria-live="polite"` status announcements for task completions/reschedules.
- **Interaction & Motion:** Subtle `150ms–200ms cubic-bezier(0.2, 0, 0, 1)` transitions for hover, modal enter, and progress bar fills; strictly honored `@media (prefers-reduced-motion: reduce)` disabling non-essential motion.
