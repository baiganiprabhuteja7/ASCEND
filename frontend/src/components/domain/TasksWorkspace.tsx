'use client'

import Link from 'next/link'
import { useCallback, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { SelectField } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Input'
import { LoadingState } from '@/components/ui/LoadingState'
import { ToastBanner } from '@/components/ui/ToastBanner'
import {
  archiveTask,
  deleteTask,
  fetchTasks,
  rescheduleTask,
  restoreTask,
  updateTask,
} from '@/lib/api/client'
import type {
  GoalRead,
  PaginatedResponse,
  ProfileRead,
  SortDirection,
  TaskPriority,
  TaskRead,
  TaskSortField,
  TaskView,
} from '@/types/api'
import { TaskFormModal } from './TaskFormModal'
import { TaskRow } from './TaskRow'
import { WorkspaceShell } from './WorkspaceShell'
import styles from './WorkspacePages.module.css'

const PAGE_SIZE = 20

const TASK_VIEWS: Array<{ id: TaskView; label: string }> = [
  { id: 'all', label: 'All tasks' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'completed', label: 'Completed' },
  { id: 'archived', label: 'Archived' },
]

interface TasksWorkspaceProps {
  profile: ProfileRead
  initialPage: PaginatedResponse<TaskRead>
  goals: GoalRead[]
  initialView?: TaskView
  todayIso: string
}

export function TasksWorkspace({
  profile,
  initialPage,
  goals,
  initialView = 'all',
  todayIso,
}: TasksWorkspaceProps) {
  const [pageData, setPageData] = useState<PaginatedResponse<TaskRead>>(initialPage)
  const [view, setView] = useState<TaskView>(initialView)
  const [queryText, setQueryText] = useState('')
  const [goalFilter, setGoalFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('')
  const [originFilter, setOriginFilter] = useState<'manual' | 'rule_engine' | ''>('')
  const [sortBy, setSortBy] = useState<TaskSortField>('scheduled_date')
  const [sortDir, setSortDir] = useState<SortDirection>('asc')
  const [offset, setOffset] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<TaskRead | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TaskRead | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const loadTasks = useCallback(
    async (overrides?: {
      view?: TaskView
      q?: string
      goal_id?: string
      priority?: TaskPriority | ''
      origin?: 'manual' | 'rule_engine' | ''
      sort_by?: TaskSortField
      sort_dir?: SortDirection
      offset?: number
    }) => {
      const nextView = overrides?.view ?? view
      const nextQ = overrides?.q ?? queryText
      const nextGoalId = overrides?.goal_id ?? goalFilter
      const nextPriority = overrides?.priority ?? priorityFilter
      const nextOrigin = overrides?.origin ?? originFilter
      const nextSortBy = overrides?.sort_by ?? sortBy
      const nextSortDir = overrides?.sort_dir ?? sortDir
      const nextOffset = overrides?.offset ?? offset

      setIsLoading(true)
      setError('')
      try {
        const result = await fetchTasks({
          view: nextView,
          q: nextQ.trim() || undefined,
          goal_id: nextGoalId || undefined,
          priority: nextPriority || undefined,
          origin: nextOrigin || undefined,
          sort_by: nextSortBy,
          sort_dir: nextSortDir,
          limit: PAGE_SIZE,
          offset: nextOffset,
        })
        setPageData(result)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load tasks.')
      } finally {
        setIsLoading(false)
      }
    },
    [view, queryText, goalFilter, priorityFilter, originFilter, sortBy, sortDir, offset],
  )

  async function handleToggleComplete(task: TaskRead) {
    setError('')
    try {
      const nextStatus = task.status === 'completed' ? 'todo' : 'completed'
      await updateTask(task.id, { status: nextStatus })
      setNotice(
        nextStatus === 'completed' ? `Completed "${task.title}".` : `Reopened "${task.title}".`,
      )
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update task.')
    }
  }

  async function handleReschedule(
    task: TaskRead,
    scheduledDate: string | null,
    dueDate: string | null,
  ) {
    setError('')
    try {
      await rescheduleTask(task.id, { scheduled_date: scheduledDate, due_date: dueDate })
      setNotice(`Rescheduled "${task.title}".`)
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reschedule task.')
    }
  }

  async function handleArchive(task: TaskRead) {
    setError('')
    try {
      await archiveTask(task.id)
      setNotice(`Archived "${task.title}".`)
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not archive task.')
    }
  }

  async function handleRestore(task: TaskRead) {
    setError('')
    try {
      await restoreTask(task.id)
      setNotice(`Restored "${task.title}".`)
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore task.')
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleteBusy(true)
    setError('')
    try {
      await deleteTask(deleteTarget.id)
      setNotice(`Deleted "${deleteTarget.title}".`)
      setDeleteTarget(null)
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete task.')
    } finally {
      setDeleteBusy(false)
    }
  }

  const nonArchivedGoals = goals.filter((g) => g.status !== 'archived')
  const totalPages = Math.max(1, Math.ceil(pageData.total / PAGE_SIZE))
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1

  return (
    <WorkspaceShell title="Tasks" activePath="/tasks" profile={profile}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Execution Queue · {todayIso}</span>
            <h1 className={styles.title}>Tasks</h1>
            <p className={styles.subtitle}>
              Filter by schedule window, manage dependencies, and update progress across goals.
            </p>
          </div>
          <div className={styles.headerActions}>
            {nonArchivedGoals.length > 0 ? (
              <Button
                onClick={() => {
                  setEditingTask(null)
                  setFormOpen(true)
                }}
              >
                <Icon name="plus" size={14} />
                New task
              </Button>
            ) : (
              <Link href="/goals">
                <Button>
                  <Icon name="target" size={14} />
                  Create a goal first
                </Button>
              </Link>
            )}
          </div>
        </header>

        {notice ? <ToastBanner message={notice} onDismiss={() => setNotice('')} /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void loadTasks()} /> : null}

        <div className={styles.tabBar} role="tablist" aria-label="Task views">
          {TASK_VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={view === item.id}
              className={`${styles.tabBtn} ${view === item.id ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setView(item.id)
                setOffset(0)
                void loadTasks({ view: item.id, offset: 0 })
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <section className={styles.toolbar} aria-label="Search and filter tasks">
          <Input
            label="Search"
            placeholder="Search task title or criteria…"
            value={queryText}
            onChange={(e) => {
              const val = e.target.value
              setQueryText(val)
              setOffset(0)
              void loadTasks({ q: val, offset: 0 })
            }}
          />

          <SelectField
            label="Goal"
            value={goalFilter}
            onChange={(e) => {
              const val = e.target.value
              setGoalFilter(val)
              setOffset(0)
              void loadTasks({ goal_id: val, offset: 0 })
            }}
          >
            <option value="">All goals</option>
            {nonArchivedGoals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </SelectField>

          <SelectField
            label="Priority"
            value={priorityFilter}
            onChange={(e) => {
              const val = e.target.value as TaskPriority | ''
              setPriorityFilter(val)
              setOffset(0)
              void loadTasks({ priority: val, offset: 0 })
            }}
          >
            <option value="">All priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </SelectField>

          <SelectField
            label="Origin"
            value={originFilter}
            onChange={(e) => {
              const val = e.target.value as 'manual' | 'rule_engine' | ''
              setOriginFilter(val)
              setOffset(0)
              void loadTasks({ origin: val, offset: 0 })
            }}
          >
            <option value="">All origins</option>
            <option value="manual">Manual</option>
            <option value="rule_engine">Rule plan</option>
          </SelectField>

          <SelectField
            label="Sort by"
            value={sortBy}
            onChange={(e) => {
              const val = e.target.value as TaskSortField
              setSortBy(val)
              setOffset(0)
              void loadTasks({ sort_by: val, offset: 0 })
            }}
          >
            <option value="scheduled_date">Scheduled date</option>
            <option value="due_date">Due date</option>
            <option value="priority">Priority</option>
            <option value="created_at">Created date</option>
            <option value="updated_at">Updated date</option>
          </SelectField>

          <Button
            variant="secondary"
            aria-label={`Sort direction ${sortDir}`}
            onClick={() => {
              const nextDir = sortDir === 'asc' ? 'desc' : 'asc'
              setSortDir(nextDir)
              void loadTasks({ sort_dir: nextDir })
            }}
          >
            {sortDir === 'asc' ? 'Asc' : 'Desc'}
          </Button>
        </section>

        {isLoading ? (
          <LoadingState label="Loading tasks…" rows={4} />
        ) : pageData.items.length === 0 ? (
          <EmptyState
            icon="checkSquare"
            title="No tasks in this view"
            description={
              nonArchivedGoals.length === 0
                ? 'Create a goal before adding scheduled tasks.'
                : 'Adjust filters or add a task for the selected goal.'
            }
            action={
              nonArchivedGoals.length > 0 && view !== 'archived' ? (
                <Button
                  onClick={() => {
                    setEditingTask(null)
                    setFormOpen(true)
                  }}
                >
                  <Icon name="plus" size={14} />
                  Create task
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className={styles.stack}>
              {pageData.items.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  todayIso={todayIso}
                  onToggleComplete={handleToggleComplete}
                  onReschedule={handleReschedule}
                  onEdit={(item) => {
                    setEditingTask(item)
                    setFormOpen(true)
                  }}
                  onArchive={(item) => void handleArchive(item)}
                  onRestore={(item) => void handleRestore(item)}
                  onDelete={(item) => setDeleteTarget(item)}
                />
              ))}
            </div>

            {pageData.total > PAGE_SIZE ? (
              <div className={styles.pagination}>
                <span>
                  Page {currentPage} of {totalPages} · {pageData.total} task
                  {pageData.total === 1 ? '' : 's'}
                </span>
                <div className={styles.headerActions}>
                  <Button
                    variant="secondary"
                    disabled={offset === 0}
                    onClick={() => {
                      const next = Math.max(0, offset - PAGE_SIZE)
                      setOffset(next)
                      void loadTasks({ offset: next })
                    }}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={offset + PAGE_SIZE >= pageData.total}
                    onClick={() => {
                      const next = offset + PAGE_SIZE
                      setOffset(next)
                      void loadTasks({ offset: next })
                    }}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}

        {formOpen ? (
          <TaskFormModal
            key={editingTask?.id ?? 'create-task'}
            open
            goals={nonArchivedGoals}
            initialTask={editingTask}
            onClose={() => {
              setFormOpen(false)
              setEditingTask(null)
            }}
            onSaved={(saved, mode) => {
              setNotice(
                mode === 'create'
                  ? `Created task "${saved.title}".`
                  : `Updated task "${saved.title}".`,
              )
              void loadTasks()
            }}
          />
        ) : null}

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete task permanently?"
          message={
            deleteTarget
              ? `Permanently delete "${deleteTarget.title}"? To preserve history instead, use Archive.`
              : ''
          }
          confirmLabel="Delete task"
          isSubmitting={deleteBusy}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </WorkspaceShell>
  )
}
