'use client'

import { useCallback, useState, type FormEvent } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { SelectField, TextareaField } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { ToastBanner } from '@/components/ui/ToastBanner'
import {
  createJournalEntry,
  deleteJournalEntry,
  fetchJournalEntries,
  updateJournalEntry,
} from '@/lib/api/client'
import { formatDateLabel, getLocalTodayIso } from '@/lib/workspace'
import type {
  GoalRead,
  JournalEntryRead,
  JournalEntryType,
  PaginatedResponse,
  ProfileRead,
} from '@/types/api'
import formStyles from './DomainForms.module.css'
import styles from './WorkspacePages.module.css'
import { WorkspaceShell } from './WorkspaceShell'

interface JournalWorkspaceProps {
  profile: ProfileRead
  initialPage: PaginatedResponse<JournalEntryRead>
  goals: GoalRead[]
}

export function JournalWorkspace({
  profile,
  initialPage,
  goals,
}: JournalWorkspaceProps) {
  const [pageData, setPageData] = useState<PaginatedResponse<JournalEntryRead>>(initialPage)
  const [entryTypeFilter, setEntryTypeFilter] = useState<JournalEntryType | ''>('')
  const [goalFilter, setGoalFilter] = useState('')
  const [searchText, setSearchText] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<JournalEntryRead | null>(null)
  const [entryType, setEntryType] = useState<JournalEntryType>('daily')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [wins, setWins] = useState('')
  const [challenges, setChallenges] = useState('')
  const [lessons, setLessons] = useState('')
  const [entryDate, setEntryDate] = useState(getLocalTodayIso(profile.timezone))
  const [goalId, setGoalId] = useState('')
  const [saving, setSaving] = useState(false)

  const reload = useCallback(
    async (overrides?: {
      entry_type?: JournalEntryType | ''
      goal_id?: string
      q?: string
    }) => {
      setError('')
      const et = overrides?.entry_type !== undefined ? overrides.entry_type : entryTypeFilter
      const gid = overrides?.goal_id !== undefined ? overrides.goal_id : goalFilter
      const q = overrides?.q !== undefined ? overrides.q : searchText
      try {
        const res = await fetchJournalEntries({
          entry_type: et || undefined,
          goal_id: gid || undefined,
          q: q.trim() || undefined,
          limit: 30,
        })
        setPageData(res)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load journal entries.')
      }
    },
    [entryTypeFilter, goalFilter, searchText],
  )

  function openModal(entry: JournalEntryRead | null) {
    setEditing(entry)
    setEntryType(entry?.entry_type ?? 'daily')
    setTitle(entry?.title ?? '')
    setContent(entry?.content ?? '')
    setWins(entry?.wins ?? '')
    setChallenges(entry?.challenges_faced ?? '')
    setLessons(entry?.lessons_learned ?? '')
    setEntryDate(entry?.entry_date ?? getLocalTodayIso(profile.timezone))
    setGoalId(entry?.goal_id ?? '')
    setModalOpen(true)
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (title.trim().length < 2 || !content.trim()) {
      setError('Title (2+ chars) and reflection content are required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        entry_type: entryType,
        title: title.trim(),
        content: content.trim(),
        wins: wins.trim(),
        challenges_faced: challenges.trim(),
        lessons_learned: lessons.trim(),
        entry_date: entryDate || null,
        goal_id: goalId || null,
      }
      if (editing) {
        await updateJournalEntry(editing.id, payload)
        setNotice(`Updated reflection "${payload.title}".`)
      } else {
        await createJournalEntry(payload)
        setNotice(`Saved reflection "${payload.title}".`)
      }
      setModalOpen(false)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save reflection.')
    } finally {
      setSaving(false)
    }
  }

  const activeGoals = goals.filter((g) => g.status !== 'archived')

  return (
    <WorkspaceShell title="Growth Journal" activePath="/journal" profile={profile}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Private Reflections</span>
            <h1 className={styles.title}>Growth Journal</h1>
            <p className={styles.subtitle}>
              Capture daily progress, weekly retrospectives, challenges faced, and lessons learned.
            </p>
          </div>
          <Button onClick={() => openModal(null)}>
            <Icon name="plus" size={14} />
            Write reflection
          </Button>
        </header>

        {notice ? <ToastBanner message={notice} onDismiss={() => setNotice('')} /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void reload()} /> : null}

        <section className={styles.toolbar} aria-label="Filter journal entries">
          <Input
            label="Search"
            placeholder="Search reflections or lessons…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void reload({ q: e.currentTarget.value })
              }
            }}
          />
          <SelectField
            label="Entry type"
            value={entryTypeFilter}
            onChange={(e) => {
              const val = e.target.value as JournalEntryType | ''
              setEntryTypeFilter(val)
              void reload({ entry_type: val })
            }}
          >
            <option value="">All types</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="milestone">Milestone</option>
            <option value="lesson">Lesson</option>
          </SelectField>
          <SelectField
            label="Goal"
            value={goalFilter}
            onChange={(e) => {
              setGoalFilter(e.target.value)
              void reload({ goal_id: e.target.value })
            }}
          >
            <option value="">All goals</option>
            {activeGoals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </SelectField>
          <Button variant="secondary" onClick={() => void reload()}>
            Apply
          </Button>
        </section>

        {pageData.items.length === 0 ? (
          <EmptyState
            icon="book"
            title="No journal entries yet"
            description="Write your first reflection to track wins, obstacles, and insights over time."
            action={<Button onClick={() => openModal(null)}>Write first entry</Button>}
          />
        ) : (
          <div className={styles.list}>
            {pageData.items.map((entry) => (
              <Card key={entry.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>{entry.title}</strong>
                      <Badge tone="accent">{entry.entry_type}</Badge>
                      {entry.goal_title ? <Badge>{entry.goal_title}</Badge> : null}
                    </div>
                    <span className={styles.kpiMeta}>{formatDateLabel(entry.entry_date)}</span>
                    <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 'var(--text-sm)' }}>
                      {entry.content}
                    </p>
                    {entry.wins ? (
                      <p className={styles.subtitle}>
                        <strong>Wins:</strong> {entry.wins}
                      </p>
                    ) : null}
                    {entry.challenges_faced ? (
                      <p className={styles.subtitle}>
                        <strong>Challenges:</strong> {entry.challenges_faced}
                      </p>
                    ) : null}
                    {entry.lessons_learned ? (
                      <p className={styles.subtitle}>
                        <strong>Lessons:</strong> {entry.lessons_learned}
                      </p>
                    ) : null}
                  </div>
                  <div className={styles.headerActions}>
                    <Button variant="secondary" onClick={() => openModal(entry)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        await deleteJournalEntry(entry.id)
                        setNotice(`Deleted "${entry.title}".`)
                        await reload()
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {modalOpen ? (
          <Modal
            open
            title={editing ? 'Edit reflection' : 'Write reflection'}
            onClose={() => setModalOpen(false)}
          >
            <form className={formStyles.form} onSubmit={handleSave} noValidate>
              <Input
                label="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <div className={formStyles.rowTwo}>
                <SelectField
                  label="Entry type"
                  value={entryType}
                  onChange={(e) => setEntryType(e.target.value as JournalEntryType)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="milestone">Milestone</option>
                  <option value="lesson">Lesson</option>
                </SelectField>
                <Input
                  label="Date"
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                />
              </div>
              <SelectField
                label="Linked goal (optional)"
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
              >
                <option value="">General reflection</option>
                {activeGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </SelectField>
              <TextareaField
                label="Reflection"
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                required
              />
              <TextareaField
                label="Wins (optional)"
                rows={2}
                value={wins}
                onChange={(e) => setWins(e.target.value)}
              />
              <TextareaField
                label="Challenges faced (optional)"
                rows={2}
                value={challenges}
                onChange={(e) => setChallenges(e.target.value)}
              />
              <TextareaField
                label="Lessons learned (optional)"
                rows={2}
                value={lessons}
                onChange={(e) => setLessons(e.target.value)}
              />
              <div className={formStyles.actions}>
                <Button variant="secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  {editing ? 'Save entry' : 'Save reflection'}
                </Button>
              </div>
            </form>
          </Modal>
        ) : null}
      </div>
    </WorkspaceShell>
  )
}
