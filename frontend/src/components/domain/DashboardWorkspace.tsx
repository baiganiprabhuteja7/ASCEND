'use client'

import Link from 'next/link'
import { useCallback, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Icon } from '@/components/ui/Icon'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { PriorityBadge } from '@/components/ui/StatusBadge'
import { ToastBanner } from '@/components/ui/ToastBanner'
import { fetchDashboardSummary, rescheduleTask, updateTask } from '@/lib/api/client'
import { formatDateLabel, formatMinutes, formatTimestamp } from '@/lib/workspace'
import type { DashboardSummaryRead, ProfileRead, TaskRead } from '@/types/api'
import { GoalCard } from './GoalCard'
import { GoalFormModal } from './GoalFormModal'
import { TaskFormModal } from './TaskFormModal'
import { WorkspaceShell } from './WorkspaceShell'
import styles from './WorkspacePages.module.css'

interface DashboardWorkspaceProps {
  profile: ProfileRead
  initialSummary: DashboardSummaryRead
}

export function DashboardWorkspace({ profile, initialSummary }: DashboardWorkspaceProps) {
  const [summary, setSummary] = useState<DashboardSummaryRead>(initialSummary)
  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [isRefreshing, setIsRefreshing] = useState(false)

  const refreshDashboard = useCallback(async () => {
    setIsRefreshing(true)
    setError('')
    try {
      const fresh = await fetchDashboardSummary()
      setSummary(fresh)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh dashboard.')
    } finally {
      setIsRefreshing(false)
    }
  }, [])

  async function handleToggleTask(task: TaskRead) {
    setError('')
    try {
      const nextStatus = task.status === 'completed' ? 'todo' : 'completed'
      await updateTask(task.id, { status: nextStatus })
      await refreshDashboard()
      setNotice(
        nextStatus === 'completed'
          ? `Completed "${task.title}".`
          : `Reopened "${task.title}".`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update task.')
    }
  }

  async function handleRescheduleTask(
    task: TaskRead,
    scheduledDate: string | null,
    dueDate: string | null,
  ) {
    setError('')
    try {
      await rescheduleTask(task.id, { scheduled_date: scheduledDate, due_date: dueDate })
      await refreshDashboard()
      setNotice(`Rescheduled "${task.title}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reschedule task.')
    }
  }

  const { stats } = summary
  const allocationPercent =
    stats.weekly_available_minutes > 0
      ? Math.round((stats.weekly_allocated_minutes / stats.weekly_available_minutes) * 100)
      : 0
  const capacityTone =
    allocationPercent > 100 ? 'danger' : allocationPercent > 85 ? 'warning' : 'accent'
  const availableGoalsForTasks = [...summary.active_goals, ...summary.completed_goals]

  return (
    <WorkspaceShell title="Overview" activePath="/dashboard" profile={profile}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>
              {formatDateLabel(summary.current_date)} · {summary.timezone}
            </span>
            <h1 className={styles.title}>
              {summary.greeting}, {summary.full_name}
            </h1>
            <p className={styles.subtitle}>
              Track active goals, scheduled execution, capacity balance, and recent activity.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button
              variant="secondary"
              onClick={() => void refreshDashboard()}
              loading={isRefreshing}
            >
              <Icon name="refresh" size={14} />
              Refresh
            </Button>
            <Link href="/planner">
              <Button variant="secondary">
                <Icon name="calendar" size={14} />
                Open planner
              </Button>
            </Link>
            <Link href="/journal">
              <Button variant="secondary">
                <Icon name="book" size={14} />
                Reflect
              </Button>
            </Link>
            <Button
              variant="secondary"
              disabled={availableGoalsForTasks.length === 0}
              onClick={() => setTaskModalOpen(true)}
            >
              <Icon name="plus" size={14} />
              Quick add task
            </Button>
            <Button onClick={() => setGoalModalOpen(true)}>
              <Icon name="plus" size={14} />
              New goal
            </Button>
          </div>
        </header>

        {notice ? <ToastBanner message={notice} onDismiss={() => setNotice('')} /> : null}
        {error ? (
          <ErrorBanner message={error} onRetry={() => void refreshDashboard()} />
        ) : null}

        <section aria-label="Workspace metrics" className={styles.kpiGrid}>
          <Card className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Goals</span>
            <span className={styles.kpiValue}>{stats.active_goals_count} active</span>
            <span className={styles.kpiMeta}>
              {stats.completed_goals_count} completed · {stats.overall_progress_percent}% overall task
              completion
            </span>
          </Card>

          <Card className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Weekly Tasks</span>
            <span className={styles.kpiValue}>
              {stats.weekly_completed_tasks} / {stats.weekly_total_tasks}
            </span>
            <span className={styles.kpiMeta}>
              {stats.today_tasks_count} scheduled today · {stats.completed_tasks_count} of{' '}
              {stats.total_non_archived_tasks} active done
            </span>
          </Card>

          <Card className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Weekly Time Budget</span>
            <span className={styles.kpiValue}>
              {formatMinutes(stats.weekly_allocated_minutes)} /{' '}
              {formatMinutes(stats.weekly_available_minutes)}
            </span>
            <ProgressBar value={allocationPercent} tone={capacityTone} />
          </Card>

          <Card className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Attention Queue</span>
            <span className={styles.kpiValue}>{stats.overdue_tasks_count} overdue</span>
            <span className={styles.kpiMeta}>
              {summary.upcoming_deadlines.length} deadline
              {summary.upcoming_deadlines.length === 1 ? '' : 's'} in the next 14 days
            </span>
          </Card>
        </section>

        {summary.overdue_tasks.length > 0 ? (
          <section className={styles.section} aria-label="Overdue tasks">
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>Overdue Tasks</h2>
              <Link href="/tasks?view=overdue" className={styles.sectionLink}>
                Open overdue queue →
              </Link>
            </div>
            <div className={styles.stack}>
              {summary.overdue_tasks.slice(0, 5).map((task) => (
                <Card key={task.id}>
                  <div className={styles.listCardRow}>
                    <div>
                      <div className={styles.listPrimary}>{task.title}</div>
                      <div className={styles.listMeta}>
                        {task.goal_title}
                        {task.due_date ? ` · Due ${formatDateLabel(task.due_date)}` : ''}
                        {task.scheduled_date
                          ? ` · Scheduled ${formatDateLabel(task.scheduled_date)}`
                          : ''}
                      </div>
                    </div>
                    <div className={styles.headerActions}>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          void handleRescheduleTask(
                            task,
                            summary.current_date,
                            task.due_date && task.due_date >= summary.current_date
                              ? task.due_date
                              : summary.current_date,
                          )
                        }
                      >
                        Move to today
                      </Button>
                      <Button onClick={() => void handleToggleTask(task)}>
                        <Icon name="check" size={14} />
                        Complete
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        ) : null}

        <div className={styles.twoCol}>
          <section className={styles.section} aria-label="Today's scheduled tasks">
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>Today&apos;s Tasks</h2>
              <Link href="/tasks?view=today" className={styles.sectionLink}>
                View all tasks →
              </Link>
            </div>

            {summary.today_tasks.length === 0 ? (
              <EmptyState
                icon="checkSquare"
                title="Nothing scheduled for today"
                description={
                  availableGoalsForTasks.length === 0
                    ? 'Create your first goal so you can schedule focused tasks.'
                    : 'Schedule an existing task for today or add a quick task.'
                }
                action={
                  availableGoalsForTasks.length > 0 ? (
                    <Button variant="secondary" onClick={() => setTaskModalOpen(true)}>
                      <Icon name="plus" size={14} />
                      Add task for today
                    </Button>
                  ) : (
                    <Button onClick={() => setGoalModalOpen(true)}>
                      <Icon name="plus" size={14} />
                      Create first goal
                    </Button>
                  )
                }
              />
            ) : (
              <Card>
                {summary.today_tasks.map((task) => (
                  <div key={task.id} className={styles.listCardRow}>
                    <div>
                      <div className={styles.listPrimary}>
                        <Link href={`/goals/${task.goal_id}`}>{task.title}</Link>
                      </div>
                      <div className={styles.listMeta}>
                        {task.goal_title}
                        {task.milestone_title ? ` · ${task.milestone_title}` : ''}
                        {task.estimated_minutes ? ` · ${formatMinutes(task.estimated_minutes)}` : ''}
                      </div>
                    </div>
                    <div className={styles.headerActions}>
                      <PriorityBadge priority={task.priority} />
                      <Button
                        variant={task.status === 'completed' ? 'secondary' : 'primary'}
                        onClick={() => void handleToggleTask(task)}
                      >
                        <Icon name="check" size={14} />
                        {task.status === 'completed' ? 'Reopen' : 'Complete'}
                      </Button>
                    </div>
                  </div>
                ))}
              </Card>
            )}
          </section>

          <div className={styles.stack}>
            <section className={styles.section} aria-label="Upcoming deadlines">
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>Upcoming Deadlines</h2>
                <Link href="/goals" className={styles.sectionLink}>
                  All goals →
                </Link>
              </div>

              {summary.upcoming_deadlines.length === 0 ? (
                <Card>
                  <p className={styles.kpiMeta}>
                    No goal or task deadlines fall within the next 14 days.
                  </p>
                </Card>
              ) : (
                <Card>
                  {summary.upcoming_deadlines.slice(0, 6).map((item) => (
                    <div key={`${item.entity_type}-${item.entity_id}`} className={styles.listCardRow}>
                      <div>
                        <div className={styles.listPrimary}>
                          <Link href={`/goals/${item.goal_id}`}>{item.title}</Link>
                        </div>
                        <div className={styles.listMeta}>{item.subtitle}</div>
                      </div>
                      <Badge tone="warning">{formatDateLabel(item.due_date)}</Badge>
                    </div>
                  ))}
                </Card>
              )}
            </section>

            <section className={styles.section} aria-label="Recent activity">
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>Recent Activity</h2>
              </div>

              {summary.recent_activity.length === 0 ? (
                <Card>
                  <p className={styles.kpiMeta}>
                    Your goal creations, milestone updates, and task completions will appear here.
                  </p>
                </Card>
              ) : (
                <Card>
                  {summary.recent_activity.slice(0, 6).map((event) => (
                    <div key={event.id} className={styles.listCardRow}>
                      <div>
                        <div className={styles.listPrimary}>{event.summary}</div>
                        <div className={styles.listMeta}>
                          {formatTimestamp(event.occurred_at, summary.timezone)}
                        </div>
                      </div>
                      <Badge>{event.entity_type}</Badge>
                    </div>
                  ))}
                </Card>
              )}
            </section>
          </div>
        </div>

        <section className={styles.section} aria-label="Active goals overview">
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Active Goals</h2>
            <Link href="/goals" className={styles.sectionLink}>
              Manage all goals →
            </Link>
          </div>

          {summary.active_goals.length === 0 ? (
            <EmptyState
              icon="target"
              title="No active goals yet"
              description="Start by defining a clear goal with your target date and weekly time budget."
              action={
                <Button onClick={() => setGoalModalOpen(true)}>
                  <Icon name="plus" size={14} />
                  Create your first goal
                </Button>
              }
            />
          ) : (
            <div className={styles.cardGrid}>
              {summary.active_goals.slice(0, 6).map((goal) => (
                <GoalCard key={goal.id} goal={goal} />
              ))}
            </div>
          )}
        </section>

        {summary.completed_goals.length > 0 ? (
          <section className={styles.section} aria-label="Completed goals">
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>Completed Goals</h2>
              <Link href="/goals?status=completed" className={styles.sectionLink}>
                View completed →
              </Link>
            </div>
            <div className={styles.cardGrid}>
              {summary.completed_goals.slice(0, 3).map((goal) => (
                <GoalCard key={goal.id} goal={goal} />
              ))}
            </div>
          </section>
        ) : null}

        {goalModalOpen ? (
          <GoalFormModal
            open
            onClose={() => setGoalModalOpen(false)}
            profileDefaults={profile}
            onSaved={(saved) => {
              setNotice(`Created goal "${saved.title}".`)
              void refreshDashboard()
            }}
          />
        ) : null}

        {taskModalOpen ? (
          <TaskFormModal
            open
            onClose={() => setTaskModalOpen(false)}
            goals={availableGoalsForTasks}
            onSaved={(saved) => {
              setNotice(`Added task "${saved.title}".`)
              void refreshDashboard()
            }}
          />
        ) : null}
      </div>
    </WorkspaceShell>
  )
}
