'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { LoadingState } from '@/components/ui/LoadingState'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { fetchAnalyticsOverview } from '@/lib/api/client'
import { formatDateLabel, formatMinutes } from '@/lib/workspace'
import type { AnalyticsOverviewResponse, ProfileRead } from '@/types/api'
import styles from './WorkspacePages.module.css'
import { WorkspaceShell } from './WorkspaceShell'

interface ProgressWorkspaceProps {
  profile: ProfileRead
  initialOverview: AnalyticsOverviewResponse
}

const HEALTH_TONE: Record<
  AnalyticsOverviewResponse['goals'][number]['schedule_health'],
  'success' | 'warning' | 'danger' | 'accent' | 'default'
> = {
  on_track: 'success',
  at_risk: 'warning',
  overdue: 'danger',
  completed: 'accent',
  no_deadline: 'default',
}

export function ProgressWorkspace({ profile, initialOverview }: ProgressWorkspaceProps) {
  const [overview, setOverview] = useState<AnalyticsOverviewResponse>(initialOverview)
  const [weeks, setWeeks] = useState<number>(initialOverview.weeks)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleWeeksChange(nextWeeks: number) {
    setWeeks(nextWeeks)
    setLoading(true)
    setError('')
    try {
      const res = await fetchAnalyticsOverview(nextWeeks)
      setOverview(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.')
    } finally {
      setLoading(false)
    }
  }

  const s = overview.summary
  const maxWeeklyTasks = Math.max(1, ...overview.weekly_trends.map((w) => w.tasks_completed))

  return (
    <WorkspaceShell title="Progress & Analytics" activePath="/progress" profile={profile}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Persisted Growth Telemetry · {overview.timezone}</span>
            <h1 className={styles.title}>Progress & Analytics</h1>
            <p className={styles.subtitle}>
              Every metric is computed directly from your persisted goals, milestones, tasks, and activity logs.
            </p>
          </div>
          <div className={styles.headerActions}>
            {[4, 8, 12].map((w) => (
              <Button
                key={w}
                variant={weeks === w ? 'primary' : 'secondary'}
                onClick={() => void handleWeeksChange(w)}
              >
                {w} weeks
              </Button>
            ))}
          </div>
        </header>

        {error ? <ErrorBanner message={error} onRetry={() => void handleWeeksChange(weeks)} /> : null}

        {loading ? (
          <LoadingState label="Calculating analytics from persisted records…" />
        ) : (
          <>
            <div className={styles.kpiGrid}>
              <Card className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Task Completion</span>
                <span className={styles.kpiValue}>{s.task_completion_rate}%</span>
                <span className={styles.kpiMeta}>
                  {s.completed_tasks} of {s.total_tasks} tasks · {s.overdue_tasks} overdue
                </span>
              </Card>
              <Card className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Milestone Completion</span>
                <span className={styles.kpiValue}>{s.milestone_completion_rate}%</span>
                <span className={styles.kpiMeta}>
                  {s.completed_milestones} of {s.total_milestones} active milestones
                </span>
              </Card>
              <Card className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Weekly Capacity</span>
                <span className={styles.kpiValue}>{s.capacity_utilization_percent}%</span>
                <span className={styles.kpiMeta}>
                  {formatMinutes(s.current_week_allocated_minutes)} / {formatMinutes(s.weekly_capacity_minutes)}
                </span>
              </Card>
              <Card className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Consistency & On-Time</span>
                <span className={styles.kpiValue}>{s.current_streak_days}d streak</span>
                <span className={styles.kpiMeta}>
                  {s.active_days_last_30} active days (30d) · {s.on_time_completion_rate}% on-time
                </span>
              </Card>
            </div>

            <div className={styles.twoCol}>
              <section className={styles.section}>
                <h2 className={styles.sectionTitle}>Weekly Completion Trend</h2>
                <Card>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {overview.weekly_trends.map((pt) => {
                      const barPct = Math.round((pt.tasks_completed / maxWeeklyTasks) * 100)
                      return (
                        <div key={pt.week_start} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)' }}>
                            <strong>{formatDateLabel(pt.week_start)}</strong>
                            <span style={{ color: 'var(--text-secondary)' }}>
                              {pt.tasks_completed} tasks · {formatMinutes(pt.actual_minutes_logged || pt.estimated_minutes_completed)} · {pt.activity_events} events
                            </span>
                          </div>
                          <ProgressBar value={barPct} label={`Tasks completed week of ${pt.week_start}`} />
                        </div>
                      )
                    })}
                  </div>
                </Card>
              </section>

              <section className={styles.section}>
                <h2 className={styles.sectionTitle}>Effort & Methodology</h2>
                <Card>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: 'var(--text-sm)' }}>
                      <strong>Estimated total:</strong> {formatMinutes(s.total_estimated_minutes)}
                    </div>
                    <div style={{ fontSize: 'var(--text-sm)' }}>
                      <strong>Completed estimated:</strong> {formatMinutes(s.completed_estimated_minutes)}
                    </div>
                    <div style={{ fontSize: 'var(--text-sm)' }}>
                      <strong>Actual logged:</strong> {formatMinutes(s.total_actual_minutes)}
                    </div>
                    <hr style={{ border: 'none', borderTop: '1px solid var(--border-subtle)' }} />
                    <strong style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      Documented Formulas
                    </strong>
                    <ul style={{ margin: 0, paddingLeft: '18px', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {overview.methodology_notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </div>
                </Card>
              </section>
            </div>

            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Goal Breakdown ({overview.goals.length})</h2>
              {overview.goals.length === 0 ? (
                <EmptyState
                  icon="barChart"
                  title="No active or completed goals yet"
                  description="Create goals and complete tasks to populate per-goal progress intelligence."
                />
              ) : (
                <div className={styles.cardGrid}>
                  {overview.goals.map((g) => (
                    <Card key={g.goal_id}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                        <Link href={`/goals/${g.goal_id}`} style={{ fontWeight: 600 }}>
                          {g.title}
                        </Link>
                        <Badge tone={HEALTH_TONE[g.schedule_health]}>
                          {g.schedule_health.replace('_', ' ')}
                        </Badge>
                      </div>
                      <ProgressBar value={g.progress_percent} label={`${g.title} progress`} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                        <span>{g.completed_tasks}/{g.total_tasks} tasks · {g.completed_milestones}/{g.total_milestones} milestones</span>
                        <span>Est {formatMinutes(g.estimated_minutes)}</span>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </WorkspaceShell>
  )
}
