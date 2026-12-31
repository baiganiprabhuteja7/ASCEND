'use client'

import Link from 'next/link'
import { useCallback, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { LoadingState } from '@/components/ui/LoadingState'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { ToastBanner } from '@/components/ui/ToastBanner'
import { fetchPlanner, rescheduleTask, updateTask } from '@/lib/api/client'
import { formatDateLabel, formatMinutes, getLocalTodayIso } from '@/lib/workspace'
import type { PlannerResponse, PlannerScale, ProfileRead, TaskRead } from '@/types/api'
import { TaskRow } from './TaskRow'
import styles from './WorkspacePages.module.css'
import { WorkspaceShell } from './WorkspaceShell'

interface PlannerWorkspaceProps {
  profile: ProfileRead
  initialPlanner: PlannerResponse
}

const SCALES: Array<{ id: PlannerScale; label: string }> = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'agenda', label: 'Agenda' },
]

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y = 2026, m = 1, d = 1] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays))
  return dt.toISOString().slice(0, 10)
}

export function PlannerWorkspace({ profile, initialPlanner }: PlannerWorkspaceProps) {
  const [planner, setPlanner] = useState<PlannerResponse>(initialPlanner)
  const [scale, setScale] = useState<PlannerScale>(initialPlanner.scale)
  const [anchorDate, setAnchorDate] = useState<string>(initialPlanner.anchor_date)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const todayIso = getLocalTodayIso(profile.timezone)

  const loadPlanner = useCallback(
    async (nextScale: PlannerScale = scale, nextDate: string = anchorDate) => {
      setLoading(true)
      setError('')
      try {
        const res = await fetchPlanner({ scale: nextScale, date: nextDate })
        setPlanner(res)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load planner.')
      } finally {
        setLoading(false)
      }
    },
    [scale, anchorDate],
  )

  function navigatePeriod(direction: -1 | 1) {
    const step = scale === 'day' ? 1 : scale === 'week' ? 7 : scale === 'month' ? 28 : 14
    const nextDate = shiftIsoDate(anchorDate, step * direction)
    setAnchorDate(nextDate)
    void loadPlanner(scale, nextDate)
  }

  async function handleToggleComplete(task: TaskRead) {
    setError('')
    try {
      const nextStatus = task.status === 'completed' ? 'todo' : 'completed'
      await updateTask(task.id, { status: nextStatus })
      setNotice(
        nextStatus === 'completed' ? `Completed "${task.title}".` : `Reopened "${task.title}".`,
      )
      await loadPlanner()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update task.')
    }
  }

  async function handleReschedule(task: TaskRead, scheduledDate: string | null, dueDate: string | null) {
    setError('')
    try {
      await rescheduleTask(task.id, { mode: 'explicit', scheduled_date: scheduledDate, due_date: dueDate })
      setNotice(`Rescheduled "${task.title}".`)
      await loadPlanner()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reschedule task.')
    }
  }

  async function handleAutoSlot(task: TaskRead) {
    setError('')
    try {
      const updated = await rescheduleTask(task.id, { mode: 'next_available_slot' })
      setNotice(
        `Moved "${task.title}" to next available capacity slot (${formatDateLabel(updated.scheduled_date)}).`,
      )
      await loadPlanner()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find available slot.')
    }
  }

  const tasksByDate = new Map<string, TaskRead[]>()
  for (const t of planner.scheduled_tasks) {
    if (!t.scheduled_date) continue
    const list = tasksByDate.get(t.scheduled_date) ?? []
    list.push(t)
    tasksByDate.set(t.scheduled_date, list)
  }

  const capacityPercent =
    planner.weekly_available_minutes > 0
      ? Math.min(100, Math.round((planner.weekly_allocated_minutes / planner.weekly_available_minutes) * 100))
      : 0

  return (
    <WorkspaceShell title="Planner" activePath="/planner" profile={profile}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>
              Calendar & Capacity · {planner.timezone} · {planner.capacity_mode === 'cross_goal' ? 'Cross-goal budget' : 'Per-goal budget'}
            </span>
            <h1 className={styles.title}>Weekly Planner & Calendar</h1>
            <p className={styles.subtitle}>
              {formatDateLabel(planner.range_start)} — {formatDateLabel(planner.range_end)}
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button variant="secondary" onClick={() => navigatePeriod(-1)}>
              Previous
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setAnchorDate(todayIso)
                void loadPlanner(scale, todayIso)
              }}
            >
              Today
            </Button>
            <Button variant="secondary" onClick={() => navigatePeriod(1)}>
              Next
            </Button>
          </div>
        </header>

        {notice ? <ToastBanner message={notice} onDismiss={() => setNotice('')} /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void loadPlanner()} /> : null}

        <Card>
          <div className={styles.sectionHeader}>
            <div>
              <strong>
                Week Capacity ({formatDateLabel(planner.week_start)} – {formatDateLabel(planner.week_end)})
              </strong>
              <p className={styles.subtitle}>
                {formatMinutes(planner.weekly_allocated_minutes)} allocated of{' '}
                {formatMinutes(planner.weekly_available_minutes)} available ·{' '}
                {formatMinutes(planner.weekly_remaining_minutes)} remaining
              </p>
            </div>
            {planner.is_week_overloaded ? (
              <Badge tone="danger">Week Overloaded</Badge>
            ) : (
              <Badge tone="success">Within Budget</Badge>
            )}
          </div>
          <div style={{ marginTop: 'var(--space-3)' }}>
            <ProgressBar value={capacityPercent} label="Weekly capacity utilization" />
          </div>
          {planner.goal_distribution.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: 'var(--space-3)' }}>
              {planner.goal_distribution.map((g) => (
                <Link key={g.goal_id} href={`/goals/${g.goal_id}`}>
                  <Badge>
                    {g.goal_title}: {g.task_count} task(s) · {formatMinutes(g.allocated_minutes)}
                  </Badge>
                </Link>
              ))}
            </div>
          ) : null}
        </Card>

        <div className={styles.tabBar} role="tablist" aria-label="Calendar scale">
          {SCALES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={scale === item.id}
              className={`${styles.tabBtn} ${scale === item.id ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setScale(item.id)
                void loadPlanner(item.id, anchorDate)
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingState label="Refreshing calendar schedule…" />
        ) : (
          <div className={styles.twoCol}>
            <section className={styles.section}>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>Scheduled Work ({planner.scheduled_tasks.length})</h2>
              </div>

              {scale === 'agenda' ? (
                planner.scheduled_tasks.length === 0 ? (
                  <EmptyState
                    icon="calendar"
                    title="No tasks scheduled in this window"
                    description="Use the unscheduled or overdue queue, or run the rule-based planner inside a goal."
                  />
                ) : (
                  <div className={styles.list}>
                    {planner.scheduled_tasks.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        onToggleComplete={handleToggleComplete}
                        onReschedule={handleReschedule}
                      />
                    ))}
                  </div>
                )
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      scale === 'day'
                        ? '1fr'
                        : scale === 'week'
                          ? 'repeat(auto-fit, minmax(220px, 1fr))'
                          : 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: 'var(--space-3)',
                  }}
                >
                  {planner.days.map((day) => {
                    const dayTasks = tasksByDate.get(day.date) ?? []
                    const isToday = day.date === todayIso
                    return (
                      <Card key={day.date}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <strong style={{ fontSize: 'var(--text-sm)' }}>
                            {formatDateLabel(day.date)}
                          </strong>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            {isToday ? <Badge tone="accent">Today</Badge> : null}
                            {day.is_overloaded ? <Badge tone="danger">Heavy</Badge> : null}
                          </div>
                        </div>
                        <p className={styles.kpiMeta} style={{ marginBottom: '8px' }}>
                          {day.task_count} task(s) · {formatMinutes(day.allocated_minutes)}
                        </p>
                        {dayTasks.length === 0 ? (
                          <p className={styles.subtitle}>No tasks</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {dayTasks.map((t) => (
                              <div
                                key={t.id}
                                style={{
                                  padding: '6px 8px',
                                  borderRadius: 'var(--radius-sm)',
                                  border: '1px solid var(--border-subtle)',
                                  fontSize: 'var(--text-xs)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '4px',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                                  <button
                                    type="button"
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      padding: 0,
                                      textAlign: 'left',
                                      color: 'var(--text-primary)',
                                      fontWeight: 600,
                                      textDecoration: t.status === 'completed' ? 'line-through' : 'none',
                                      cursor: 'pointer',
                                    }}
                                    onClick={() => void handleToggleComplete(t)}
                                  >
                                    {t.title}
                                  </button>
                                  <span>{formatMinutes(t.estimated_minutes)}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                                  <Link href={`/goals/${t.goal_id}`} className={styles.breadcrumbLink}>
                                    {t.goal_title}
                                  </Link>
                                  {t.status !== 'completed' ? (
                                    <button
                                      type="button"
                                      className={styles.breadcrumbLink}
                                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                                      onClick={() => void handleAutoSlot(t)}
                                    >
                                      Next slot
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </Card>
                    )
                  })}
                </div>
              )}
            </section>

            <div className={styles.stack}>
              <section className={styles.section}>
                <div className={styles.sectionHeader}>
                  <h2 className={styles.sectionTitle}>Overdue Queue ({planner.overdue_tasks.length})</h2>
                </div>
                {planner.overdue_tasks.length === 0 ? (
                  <Card>
                    <p className={styles.subtitle}>No overdue tasks.</p>
                  </Card>
                ) : (
                  <div className={styles.list}>
                    {planner.overdue_tasks.map((task) => (
                      <Card key={task.id}>
                        <div className={styles.listItem}>
                          <div>
                            <div className={styles.listPrimary}>{task.title}</div>
                            <div className={styles.listMeta}>
                              {task.goal_title} · Due {formatDateLabel(task.due_date ?? task.scheduled_date)}
                            </div>
                          </div>
                          <div className={styles.headerActions}>
                            <Button
                              variant="secondary"
                              onClick={() => void handleReschedule(task, todayIso, task.due_date)}
                            >
                              Move to today
                            </Button>
                            <Button variant="ghost" onClick={() => void handleAutoSlot(task)}>
                              Next slot
                            </Button>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </section>

              <section className={styles.section}>
                <div className={styles.sectionHeader}>
                  <h2 className={styles.sectionTitle}>Unscheduled Backlog ({planner.unscheduled_tasks.length})</h2>
                </div>
                {planner.unscheduled_tasks.length === 0 ? (
                  <Card>
                    <p className={styles.subtitle}>All active tasks are scheduled.</p>
                  </Card>
                ) : (
                  <div className={styles.list}>
                    {planner.unscheduled_tasks.map((task) => (
                      <Card key={task.id}>
                        <div className={styles.listItem}>
                          <div>
                            <div className={styles.listPrimary}>{task.title}</div>
                            <div className={styles.listMeta}>
                              {task.goal_title} · {formatMinutes(task.estimated_minutes)}
                            </div>
                          </div>
                          <Button variant="secondary" onClick={() => void handleAutoSlot(task)}>
                            Schedule next slot
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </WorkspaceShell>
  )
}
