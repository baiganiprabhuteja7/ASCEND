'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Icon } from '@/components/ui/Icon'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { PriorityBadge, StatusBadge } from '@/components/ui/StatusBadge'
import { ToastBanner } from '@/components/ui/ToastBanner'
import {
  archiveGoal,
  archiveMilestone,
  archiveTask,
  deleteGoal,
  deleteTask,
  fetchGoalWorkspace,
  reorderMilestones,
  rescheduleTask,
  restoreGoal,
  restoreTask,
  updateTask,
} from '@/lib/api/client'
import { formatDateLabel, formatMinutes, formatTimestamp } from '@/lib/workspace'
import type {
  GoalWorkspaceRead,
  MilestoneRead,
  ProfileRead,
  TaskRead,
} from '@/types/api'
import { GoalFormModal } from './GoalFormModal'
import { MilestoneFormModal } from './MilestoneFormModal'
import { PlanGeneratorModal } from './PlanGeneratorModal'
import { TaskFormModal } from './TaskFormModal'
import { TaskRow } from './TaskRow'
import { WorkspaceShell } from './WorkspaceShell'
import styles from './WorkspacePages.module.css'

interface GoalDetailWorkspaceProps {
  profile: ProfileRead
  initialWorkspace: GoalWorkspaceRead
  todayIso: string
}

export function GoalDetailWorkspace({
  profile,
  initialWorkspace,
  todayIso,
}: GoalDetailWorkspaceProps) {
  const router = useRouter()
  const [workspace, setWorkspace] = useState<GoalWorkspaceRead>(initialWorkspace)
  const [taskFilter, setTaskFilter] = useState<'all' | 'open' | 'completed' | 'archived'>('all')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const [planModalOpen, setPlanModalOpen] = useState(false)
  const [milestoneModalOpen, setMilestoneModalOpen] = useState(false)
  const [editingMilestone, setEditingMilestone] = useState<MilestoneRead | null>(null)
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [defaultMilestoneId, setDefaultMilestoneId] = useState<string | undefined>(undefined)
  const [editingTask, setEditingTask] = useState<TaskRead | null>(null)

  const [confirmState, setConfirmState] = useState<{
    type: 'archive_goal' | 'delete_goal' | 'archive_milestone' | 'delete_task'
    title: string
    message: string
    confirmLabel: string
    targetId: string
  } | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  const reloadWorkspace = useCallback(async () => {
    setError('')
    try {
      const fresh = await fetchGoalWorkspace(workspace.goal.id)
      setWorkspace(fresh)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh goal workspace.')
    }
  }, [workspace.goal.id])

  async function handleReorder(index: number, direction: -1 | 1) {
    const swapIndex = index + direction
    if (swapIndex < 0 || swapIndex >= workspace.milestones.length) return
    const nextOrder = [...workspace.milestones]
    const currentItem = nextOrder[index]
    const targetItem = nextOrder[swapIndex]
    if (!currentItem || !targetItem) return
    nextOrder[index] = targetItem
    nextOrder[swapIndex] = currentItem

    setError('')
    try {
      await reorderMilestones(
        workspace.goal.id,
        nextOrder.map((m) => m.id),
      )
      setNotice('Updated milestone order.')
      await reloadWorkspace()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reorder milestones.')
    }
  }

  async function handleToggleTask(task: TaskRead) {
    setError('')
    try {
      const nextStatus = task.status === 'completed' ? 'todo' : 'completed'
      await updateTask(task.id, { status: nextStatus })
      setNotice(
        nextStatus === 'completed' ? `Completed "${task.title}".` : `Reopened "${task.title}".`,
      )
      await reloadWorkspace()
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
      setNotice(`Updated dates for "${task.title}".`)
      await reloadWorkspace()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reschedule task.')
    }
  }

  async function handleArchiveTask(task: TaskRead) {
    setError('')
    try {
      await archiveTask(task.id)
      setNotice(`Archived "${task.title}".`)
      await reloadWorkspace()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not archive task.')
    }
  }

  async function handleRestoreTask(task: TaskRead) {
    setError('')
    try {
      await restoreTask(task.id)
      setNotice(`Restored "${task.title}".`)
      await reloadWorkspace()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore task.')
    }
  }

  async function handleRestoreGoal() {
    setError('')
    try {
      await restoreGoal(workspace.goal.id)
      setNotice('Restored goal.')
      await reloadWorkspace()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore goal.')
    }
  }

  async function executeConfirm() {
    if (!confirmState) return
    setConfirmBusy(true)
    setError('')
    try {
      if (confirmState.type === 'archive_goal') {
        await archiveGoal(confirmState.targetId)
        setNotice('Archived goal.')
        setConfirmState(null)
        await reloadWorkspace()
      } else if (confirmState.type === 'delete_goal') {
        await deleteGoal(confirmState.targetId)
        setConfirmState(null)
        router.push('/goals')
        router.refresh()
      } else if (confirmState.type === 'archive_milestone') {
        await archiveMilestone(confirmState.targetId)
        setNotice('Archived milestone. Associated tasks were preserved.')
        setConfirmState(null)
        await reloadWorkspace()
      } else if (confirmState.type === 'delete_task') {
        await deleteTask(confirmState.targetId)
        setNotice('Deleted task.')
        setConfirmState(null)
        await reloadWorkspace()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.')
    } finally {
      setConfirmBusy(false)
    }
  }

  const { goal, milestones, tasks, recent_activity: recentActivity } = workspace
  const isGoalArchived = goal.status === 'archived'

  const filteredTasks = tasks.filter((task) => {
    if (taskFilter === 'archived') return task.status === 'archived'
    if (task.status === 'archived') return false
    if (taskFilter === 'open') return task.status === 'todo' || task.status === 'in_progress'
    if (taskFilter === 'completed') return task.status === 'completed'
    return true
  })

  return (
    <WorkspaceShell title={goal.title} activePath="/goals" profile={profile}>
      <div className={styles.page}>
        <div>
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/dashboard" className={styles.breadcrumbLink}>
              Overview
            </Link>
            <span>/</span>
            <Link href="/goals" className={styles.breadcrumbLink}>
              Goals
            </Link>
            <span>/</span>
            <span>{goal.title}</span>
          </nav>

          <header className={styles.header}>
            <div>
              <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-2)', flexWrap: 'wrap' }}>
                <StatusBadge status={goal.status} />
                <PriorityBadge priority={goal.priority} />
                <Badge>{goal.category}</Badge>
              </div>
              <h1 className={styles.title}>{goal.title}</h1>
              {goal.description ? <p className={styles.subtitle}>{goal.description}</p> : null}
            </div>

            <div className={styles.headerActions}>
              {!isGoalArchived ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => setPlanModalOpen(true)}
                  >
                    <Icon name="layers" size={14} />
                    {workspace.active_plan_revision ? 'Regenerate plan' : 'Generate plan'}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setEditingMilestone(null)
                      setMilestoneModalOpen(true)
                    }}
                  >
                    <Icon name="plus" size={14} />
                    Add milestone
                  </Button>
                  <Button
                    onClick={() => {
                      setEditingTask(null)
                      setDefaultMilestoneId(undefined)
                      setTaskModalOpen(true)
                    }}
                  >
                    <Icon name="plus" size={14} />
                    Add task
                  </Button>
                  <Button variant="secondary" onClick={() => setGoalModalOpen(true)}>
                    <Icon name="edit" size={14} />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setConfirmState({
                        type: 'archive_goal',
                        title: 'Archive goal?',
                        message: `Archive "${goal.title}"? You can restore it later from the Goals archive filter.`,
                        confirmLabel: 'Archive goal',
                        targetId: goal.id,
                      })
                    }
                  >
                    <Icon name="archive" size={14} />
                    Archive
                  </Button>
                </>
              ) : (
                <Button onClick={() => void handleRestoreGoal()}>
                  <Icon name="rotateCcw" size={14} />
                  Restore goal
                </Button>
              )}
              <Button
                variant="ghost"
                aria-label="Delete goal"
                onClick={() =>
                  setConfirmState({
                    type: 'delete_goal',
                    title: 'Delete goal permanently?',
                    message: `This permanently deletes "${goal.title}", its milestones, and its tasks.`,
                    confirmLabel: 'Delete goal',
                    targetId: goal.id,
                  })
                }
              >
                <Icon name="trash" size={14} />
              </Button>
            </div>
          </header>
        </div>

        {notice ? <ToastBanner message={notice} onDismiss={() => setNotice('')} /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void reloadWorkspace()} /> : null}

        <Card>
          <div className={styles.stack}>
            <ProgressBar
              value={goal.progress_percent}
              label={
                goal.total_tasks === 0
                  ? 'No non-archived tasks yet'
                  : `${goal.completed_tasks} of ${goal.total_tasks} tasks completed`
              }
              summaryText={`${goal.progress_percent}%`}
              tone={goal.status === 'completed' ? 'success' : 'accent'}
            />

            <div className={styles.kvGrid}>
              <div>
                <div className={styles.kvLabel}>Target deadline</div>
                <div className={styles.kvVal}>
                  {goal.target_date ? formatDateLabel(goal.target_date) : 'No deadline set'}
                </div>
              </div>
              <div>
                <div className={styles.kvLabel}>Weekly budget</div>
                <div className={styles.kvVal}>{goal.weekly_available_hours} hours / week</div>
              </div>
              <div>
                <div className={styles.kvLabel}>Estimated / Actual effort</div>
                <div className={styles.kvVal}>
                  {formatMinutes(goal.estimated_minutes_total)} planned ·{' '}
                  {formatMinutes(goal.actual_minutes_total)} actual
                </div>
              </div>
              <div>
                <div className={styles.kvLabel}>Skill level & style</div>
                <div className={styles.kvVal}>
                  {goal.skill_level} · {goal.learning_preferences.replace('_', ' ')}
                </div>
              </div>
            </div>

            {goal.learning_constraints ? (
              <p className={styles.subtitle}>
                <strong>Constraints:</strong> {goal.learning_constraints}
              </p>
            ) : null}
          </div>
        </Card>

        <section className={styles.section} aria-label="Milestones">
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Milestones ({milestones.length})</h2>
            {!isGoalArchived ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setEditingMilestone(null)
                  setMilestoneModalOpen(true)
                }}
              >
                <Icon name="plus" size={14} />
                New milestone
              </Button>
            ) : null}
          </div>

          {milestones.length === 0 ? (
            <EmptyState
              icon="layers"
              title="No milestones yet"
              description="Break this goal into ordered milestones to track checkpoint progress."
              action={
                !isGoalArchived ? (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <Button
                      variant="secondary"
                      onClick={() => setPlanModalOpen(true)}
                    >
                      <Icon name="layers" size={14} />
                      {workspace.active_plan_revision ? 'Regenerate plan' : 'Generate plan'}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setEditingMilestone(null)
                        setMilestoneModalOpen(true)
                      }}
                    >
                      <Icon name="plus" size={14} />
                      Add milestone
                    </Button>
                  </div>
                ) : undefined
              }
            />
          ) : (
            <div className={styles.stack}>
              {milestones.map((milestone, index) => (
                <Card key={milestone.id} className={styles.milestoneCard}>
                  <div className={styles.milestoneHeader}>
                    <div>
                      <div className={styles.milestoneTitleWrap}>
                        <span className={styles.seqPill}>{milestone.sequence}</span>
                        <h3 className={styles.listPrimary}>{milestone.title}</h3>
                        <Badge>{milestone.origin === 'manual' ? 'Manual' : 'Plan'}</Badge>
                        {milestone.target_date ? (
                          <Badge tone="accent">{formatDateLabel(milestone.target_date)}</Badge>
                        ) : null}
                      </div>
                      {milestone.description ? (
                        <p className={styles.subtitle}>{milestone.description}</p>
                      ) : null}
                    </div>

                    {!isGoalArchived ? (
                      <div className={styles.headerActions}>
                        <Button
                          variant="ghost"
                          aria-label={`Move milestone ${milestone.title} up`}
                          disabled={index === 0}
                          onClick={() => void handleReorder(index, -1)}
                        >
                          <Icon name="chevronUp" size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          aria-label={`Move milestone ${milestone.title} down`}
                          disabled={index === milestones.length - 1}
                          onClick={() => void handleReorder(index, 1)}
                        >
                          <Icon name="chevronDown" size={14} />
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditingTask(null)
                            setDefaultMilestoneId(milestone.id)
                            setTaskModalOpen(true)
                          }}
                        >
                          <Icon name="plus" size={14} />
                          Task
                        </Button>
                        <Button
                          variant="ghost"
                          aria-label={`Edit milestone ${milestone.title}`}
                          onClick={() => {
                            setEditingMilestone(milestone)
                            setMilestoneModalOpen(true)
                          }}
                        >
                          <Icon name="edit" size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          aria-label={`Archive milestone ${milestone.title}`}
                          onClick={() =>
                            setConfirmState({
                              type: 'archive_milestone',
                              title: 'Archive milestone?',
                              message: `Archive "${milestone.title}"? All tasks currently under it will be preserved without a milestone.`,
                              confirmLabel: 'Archive milestone',
                              targetId: milestone.id,
                            })
                          }
                        >
                          <Icon name="archive" size={14} />
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <ProgressBar
                    value={milestone.progress_percent}
                    label={
                      milestone.total_tasks === 0
                        ? '0 tasks assigned'
                        : `${milestone.completed_tasks} of ${milestone.total_tasks} tasks (${formatMinutes(milestone.estimated_minutes_total)})`
                    }
                    summaryText={`${milestone.progress_percent}%`}
                    tone={milestone.progress_percent === 100 && milestone.total_tasks > 0 ? 'success' : 'accent'}
                  />
                </Card>
              ))}
            </div>
          )}
        </section>

        <section className={styles.section} aria-label="Goal tasks">
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Tasks</h2>
            <div className={styles.tabBar} role="tablist" aria-label="Filter goal tasks">
              {(
                [
                  { id: 'all', label: 'All active' },
                  { id: 'open', label: 'Open' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'archived', label: 'Archived' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={taskFilter === tab.id}
                  className={`${styles.tabBtn} ${taskFilter === tab.id ? styles.tabBtnActive : ''}`}
                  onClick={() => setTaskFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <EmptyState
              icon="checkSquare"
              title="No tasks in this view"
              description="Add tasks directly to this goal or assign them to a milestone."
              action={
                !isGoalArchived ? (
                  <Button
                    onClick={() => {
                      setEditingTask(null)
                      setDefaultMilestoneId(undefined)
                      setTaskModalOpen(true)
                    }}
                  >
                    <Icon name="plus" size={14} />
                    Add task
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className={styles.stack}>
              {filteredTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  todayIso={todayIso}
                  showGoalLink={false}
                  onToggleComplete={handleToggleTask}
                  onReschedule={handleRescheduleTask}
                  onEdit={(item) => {
                    setEditingTask(item)
                    setDefaultMilestoneId(undefined)
                    setTaskModalOpen(true)
                  }}
                  onArchive={(item) => void handleArchiveTask(item)}
                  onRestore={(item) => void handleRestoreTask(item)}
                  onDelete={(item) =>
                    setConfirmState({
                      type: 'delete_task',
                      title: 'Delete task permanently?',
                      message: `Delete "${item.title}"? This action cannot be undone.`,
                      confirmLabel: 'Delete task',
                      targetId: item.id,
                    })
                  }
                />
              ))}
            </div>
          )}
        </section>

        <section className={styles.section} aria-label="Recent goal activity">
          <h2 className={styles.sectionTitle}>Recent Goal Activity</h2>
          {recentActivity.length === 0 ? (
            <Card>
              <p className={styles.kpiMeta}>No activity recorded for this goal yet.</p>
            </Card>
          ) : (
            <Card>
              {recentActivity.map((event) => (
                <div key={event.id} className={styles.listCardRow}>
                  <div>
                    <div className={styles.listPrimary}>{event.summary}</div>
                    <div className={styles.listMeta}>
                      {formatTimestamp(event.occurred_at, profile.timezone)}
                    </div>
                  </div>
                  <Badge>{event.event_type.replace('_', ' ')}</Badge>
                </div>
              ))}
            </Card>
          )}
        </section>

        {goalModalOpen ? (
          <GoalFormModal
            key={`edit-goal-${goal.id}`}
            open
            initialGoal={goal}
            profileDefaults={profile}
            onClose={() => setGoalModalOpen(false)}
            onSaved={() => {
              setNotice('Updated goal details.')
              void reloadWorkspace()
            }}
          />
        ) : null}

        {milestoneModalOpen ? (
          <MilestoneFormModal
            key={editingMilestone?.id ?? 'create-milestone'}
            open
            goalId={goal.id}
            initialMilestone={editingMilestone}
            onClose={() => {
              setMilestoneModalOpen(false)
              setEditingMilestone(null)
            }}
            onSaved={(saved, mode) => {
              setNotice(
                mode === 'create'
                  ? `Created milestone "${saved.title}".`
                  : `Updated milestone "${saved.title}".`,
              )
              void reloadWorkspace()
            }}
          />
        ) : null}

        {taskModalOpen ? (
          <TaskFormModal
            key={editingTask?.id ?? `create-task-${defaultMilestoneId ?? 'goal'}`}
            open
            goals={[goal]}
            defaultGoalId={goal.id}
            defaultMilestoneId={defaultMilestoneId}
            initialTask={editingTask}
            initialMilestones={milestones}
            initialDependencyCandidates={tasks.filter((t) => t.status !== 'archived')}
            onClose={() => {
              setTaskModalOpen(false)
              setEditingTask(null)
              setDefaultMilestoneId(undefined)
            }}
            onSaved={(saved, mode) => {
              setNotice(
                mode === 'create'
                  ? `Added task "${saved.title}".`
                  : `Updated task "${saved.title}".`,
              )
              void reloadWorkspace()
            }}
          />
        ) : null}

        {planModalOpen ? (
          <PlanGeneratorModal
            open
            goalId={goal.id}
            goalTitle={goal.title}
            onClose={() => setPlanModalOpen(false)}
            onApplied={(result) => {
              setNotice(result.summary)
              void reloadWorkspace()
            }}
          />
        ) : null}

        <ConfirmDialog
          open={Boolean(confirmState)}
          title={confirmState?.title ?? ''}
          message={confirmState?.message ?? ''}
          confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
          isSubmitting={confirmBusy}
          onConfirm={() => void executeConfirm()}
          onCancel={() => setConfirmState(null)}
        />
      </div>
    </WorkspaceShell>
  )
}
