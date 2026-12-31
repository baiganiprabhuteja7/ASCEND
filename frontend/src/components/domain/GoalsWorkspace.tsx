'use client'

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
import { archiveGoal, fetchGoals, restoreGoal } from '@/lib/api/client'
import { GOAL_CATEGORIES } from '@/lib/workspace'
import type {
  GoalPriority,
  GoalRead,
  GoalSortField,
  GoalStatus,
  PaginatedResponse,
  ProfileRead,
  SortDirection,
} from '@/types/api'
import { GoalCard } from './GoalCard'
import { GoalFormModal } from './GoalFormModal'
import { WorkspaceShell } from './WorkspaceShell'
import styles from './WorkspacePages.module.css'

const PAGE_SIZE = 12

interface GoalsWorkspaceProps {
  profile: ProfileRead
  initialPage: PaginatedResponse<GoalRead>
  initialStatusFilter?: GoalStatus | 'active'
}

export function GoalsWorkspace({
  profile,
  initialPage,
  initialStatusFilter = 'active',
}: GoalsWorkspaceProps) {
  const [pageData, setPageData] = useState<PaginatedResponse<GoalRead>>(initialPage)
  const [queryText, setQueryText] = useState('')
  const [statusFilter, setStatusFilter] = useState<GoalStatus | 'active'>(initialStatusFilter)
  const [categoryFilter, setCategoryFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState<GoalPriority | ''>('')
  const [sortBy, setSortBy] = useState<GoalSortField>('updated_at')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [offset, setOffset] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingGoal, setEditingGoal] = useState<GoalRead | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<GoalRead | null>(null)
  const [archiveBusy, setArchiveBusy] = useState(false)

  const loadGoals = useCallback(
    async (overrides?: {
      q?: string
      status?: GoalStatus | 'active'
      category?: string
      priority?: GoalPriority | ''
      sort_by?: GoalSortField
      sort_dir?: SortDirection
      offset?: number
    }) => {
      const nextQ = overrides?.q ?? queryText
      const nextStatus = overrides?.status ?? statusFilter
      const nextCategory = overrides?.category ?? categoryFilter
      const nextPriority = overrides?.priority ?? priorityFilter
      const nextSortBy = overrides?.sort_by ?? sortBy
      const nextSortDir = overrides?.sort_dir ?? sortDir
      const nextOffset = overrides?.offset ?? offset

      setIsLoading(true)
      setError('')
      try {
        const result = await fetchGoals({
          q: nextQ.trim() || undefined,
          status: nextStatus === 'active' ? undefined : nextStatus,
          include_archived: nextStatus === 'archived',
          category: nextCategory || undefined,
          priority: nextPriority || undefined,
          sort_by: nextSortBy,
          sort_dir: nextSortDir,
          limit: PAGE_SIZE,
          offset: nextOffset,
        })
        setPageData(result)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load goals.')
      } finally {
        setIsLoading(false)
      }
    },
    [queryText, statusFilter, categoryFilter, priorityFilter, sortBy, sortDir, offset],
  )

  async function confirmArchive() {
    if (!archiveTarget) return
    setArchiveBusy(true)
    setError('')
    try {
      await archiveGoal(archiveTarget.id)
      setNotice(`Archived "${archiveTarget.title}".`)
      setArchiveTarget(null)
      await loadGoals()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not archive goal.')
    } finally {
      setArchiveBusy(false)
    }
  }

  async function handleRestore(goal: GoalRead) {
    setError('')
    try {
      await restoreGoal(goal.id)
      setNotice(`Restored "${goal.title}".`)
      await loadGoals()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore goal.')
    }
  }

  const totalPages = Math.max(1, Math.ceil(pageData.total / PAGE_SIZE))
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1

  return (
    <WorkspaceShell title="Goals" activePath="/goals" profile={profile}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Goal Management</span>
            <h1 className={styles.title}>Goals</h1>
            <p className={styles.subtitle}>
              Create structured goals, organize milestones, and track completion from real tasks.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button
              onClick={() => {
                setEditingGoal(null)
                setFormOpen(true)
              }}
            >
              <Icon name="plus" size={14} />
              New goal
            </Button>
          </div>
        </header>

        {notice ? <ToastBanner message={notice} onDismiss={() => setNotice('')} /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void loadGoals()} /> : null}

        <section className={styles.toolbar} aria-label="Search and filter goals">
          <Input
            label="Search"
            placeholder="Search title or description…"
            value={queryText}
            onChange={(e) => {
              const val = e.target.value
              setQueryText(val)
              setOffset(0)
              void loadGoals({ q: val, offset: 0 })
            }}
          />

          <SelectField
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              const val = e.target.value as GoalStatus | 'active'
              setStatusFilter(val)
              setOffset(0)
              void loadGoals({ status: val, offset: 0 })
            }}
          >
            <option value="active">All active</option>
            <option value="not_started">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </SelectField>

          <SelectField
            label="Category"
            value={categoryFilter}
            onChange={(e) => {
              const val = e.target.value
              setCategoryFilter(val)
              setOffset(0)
              void loadGoals({ category: val, offset: 0 })
            }}
          >
            <option value="">All categories</option>
            {GOAL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </SelectField>

          <SelectField
            label="Priority"
            value={priorityFilter}
            onChange={(e) => {
              const val = e.target.value as GoalPriority | ''
              setPriorityFilter(val)
              setOffset(0)
              void loadGoals({ priority: val, offset: 0 })
            }}
          >
            <option value="">All priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </SelectField>

          <SelectField
            label="Sort by"
            value={sortBy}
            onChange={(e) => {
              const val = e.target.value as GoalSortField
              setSortBy(val)
              setOffset(0)
              void loadGoals({ sort_by: val, offset: 0 })
            }}
          >
            <option value="updated_at">Last updated</option>
            <option value="target_date">Deadline</option>
            <option value="created_at">Created date</option>
            <option value="progress">Progress %</option>
            <option value="priority">Priority</option>
          </SelectField>

          <Button
            variant="secondary"
            aria-label={`Sort direction ${sortDir}`}
            onClick={() => {
              const nextDir = sortDir === 'desc' ? 'asc' : 'desc'
              setSortDir(nextDir)
              void loadGoals({ sort_dir: nextDir })
            }}
          >
            {sortDir === 'desc' ? 'Desc' : 'Asc'}
          </Button>
        </section>

        {isLoading ? (
          <LoadingState label="Loading your goals…" rows={3} />
        ) : pageData.items.length === 0 ? (
          <EmptyState
            icon="target"
            title={
              statusFilter === 'archived'
                ? 'No archived goals'
                : queryText || categoryFilter || priorityFilter || statusFilter !== 'active'
                  ? 'No goals match these filters'
                  : 'Create your first goal'
            }
            description={
              statusFilter === 'archived'
                ? 'Goals you archive remain recoverable here.'
                : 'Define an objective, target deadline, and weekly time budget to get started.'
            }
            action={
              statusFilter !== 'archived' ? (
                <Button
                  onClick={() => {
                    setEditingGoal(null)
                    setFormOpen(true)
                  }}
                >
                  <Icon name="plus" size={14} />
                  New goal
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className={styles.cardGrid}>
              {pageData.items.map((goal) => (
                <GoalCard
                  key={goal.id}
                  goal={goal}
                  onEdit={(item) => {
                    setEditingGoal(item)
                    setFormOpen(true)
                  }}
                  onArchive={(item) => setArchiveTarget(item)}
                  onRestore={(item) => void handleRestore(item)}
                />
              ))}
            </div>

            {pageData.total > PAGE_SIZE ? (
              <div className={styles.pagination}>
                <span>
                  Page {currentPage} of {totalPages} · {pageData.total} goal
                  {pageData.total === 1 ? '' : 's'}
                </span>
                <div className={styles.headerActions}>
                  <Button
                    variant="secondary"
                    disabled={offset === 0}
                    onClick={() => {
                      const next = Math.max(0, offset - PAGE_SIZE)
                      setOffset(next)
                      void loadGoals({ offset: next })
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
                      void loadGoals({ offset: next })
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
          <GoalFormModal
            key={editingGoal?.id ?? 'create-goal'}
            open
            initialGoal={editingGoal}
            profileDefaults={profile}
            onClose={() => {
              setFormOpen(false)
              setEditingGoal(null)
            }}
            onSaved={(saved, mode) => {
              setNotice(
                mode === 'create'
                  ? `Created goal "${saved.title}".`
                  : `Updated goal "${saved.title}".`,
              )
              void loadGoals()
            }}
          />
        ) : null}

        <ConfirmDialog
          open={Boolean(archiveTarget)}
          title="Archive goal?"
          message={
            archiveTarget
              ? `"${archiveTarget.title}" will be excluded from active dashboard statistics. You can restore it later from Archived goals.`
              : ''
          }
          confirmLabel="Archive goal"
          isSubmitting={archiveBusy}
          onConfirm={() => void confirmArchive()}
          onCancel={() => setArchiveTarget(null)}
        />
      </div>
    </WorkspaceShell>
  )
}
