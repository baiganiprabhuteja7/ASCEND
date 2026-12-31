'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { SelectField } from '@/components/ui/Field'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { ToastBanner } from '@/components/ui/ToastBanner'
import {
  fetchChallenges,
  joinChallenge,
  updateChallengeParticipation,
} from '@/lib/api/client'
import { formatDateLabel } from '@/lib/workspace'
import type {
  ChallengeCategory,
  ChallengeWithParticipationRead,
  GoalRead,
  ProfileRead,
} from '@/types/api'
import styles from './WorkspacePages.module.css'
import { WorkspaceShell } from './WorkspaceShell'

interface ChallengesWorkspaceProps {
  profile: ProfileRead
  initialChallenges: ChallengeWithParticipationRead[]
  goals: GoalRead[]
}

export function ChallengesWorkspace({
  profile,
  initialChallenges,
  goals,
}: ChallengesWorkspaceProps) {
  const [challenges, setChallenges] = useState<ChallengeWithParticipationRead[]>(initialChallenges)
  const [category, setCategory] = useState<ChallengeCategory | 'all'>('all')
  const [linkGoalByChallenge, setLinkGoalByChallenge] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function reload(nextCat: ChallengeCategory | 'all' = category) {
    setError('')
    try {
      const list = await fetchChallenges(nextCat === 'all' ? undefined : nextCat)
      setChallenges(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load challenges.')
    }
  }

  async function handleJoin(challengeId: string) {
    setBusyId(challengeId)
    setError('')
    try {
      await joinChallenge(challengeId, linkGoalByChallenge[challengeId] || null)
      setNotice('Joined challenge.')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join challenge.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleStep(
    partId: string,
    currentSteps: string[],
    stepId: string,
  ) {
    setBusyId(partId)
    setError('')
    const next = currentSteps.includes(stepId)
      ? currentSteps.filter((id) => id !== stepId)
      : [...currentSteps, stepId]
    try {
      await updateChallengeParticipation(partId, { completed_step_ids: next })
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update step.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleStatusChange(
    partId: string,
    status: 'completed' | 'abandoned',
  ) {
    setBusyId(partId)
    setError('')
    try {
      await updateChallengeParticipation(partId, { status })
      setNotice(status === 'completed' ? 'Challenge completed!' : 'Left challenge.')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update challenge status.')
    } finally {
      setBusyId(null)
    }
  }

  const activeGoals = goals.filter((g) => g.status !== 'archived')

  return (
    <WorkspaceShell title="Challenges" activePath="/challenges" profile={profile}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Curated Growth Sprints</span>
            <h1 className={styles.title}>Challenges</h1>
            <p className={styles.subtitle}>
              Join structured Learn, Make, and Connect challenges and optionally link them to your active goals.
            </p>
          </div>
          <div className={styles.headerActions}>
            {(['all', 'learn', 'make', 'connect'] as const).map((cat) => (
              <Button
                key={cat}
                variant={category === cat ? 'primary' : 'secondary'}
                onClick={() => {
                  setCategory(cat)
                  void reload(cat)
                }}
              >
                {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
              </Button>
            ))}
          </div>
        </header>

        {notice ? <ToastBanner message={notice} onDismiss={() => setNotice('')} /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void reload()} /> : null}

        {challenges.length === 0 ? (
          <EmptyState
            icon="flag"
            title="No challenges match this category"
            description="Switch filters to explore Learn, Make, and Connect challenges."
          />
        ) : (
          <div className={styles.cardGrid}>
            {challenges.map((ch) => {
              const active = ch.active_participation
              const completedCount = active ? active.completed_step_ids.length : 0
              const pct =
                ch.steps.length > 0 ? Math.round((completedCount / ch.steps.length) * 100) : 0

              return (
                <Card key={ch.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <Badge tone="accent">{ch.category}</Badge>
                    <span className={styles.kpiMeta}>
                      {ch.duration_days}d · {ch.difficulty}
                    </span>
                  </div>
                  <h2 className={styles.sectionTitle} style={{ marginBottom: '6px' }}>
                    {ch.title}
                  </h2>
                  <p className={styles.subtitle} style={{ marginBottom: '12px' }}>
                    {ch.description}
                  </p>

                  {active ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <ProgressBar value={pct} label={`${ch.title} progress`} />
                      {active.linked_goal_title ? (
                        <span className={styles.kpiMeta}>Linked goal: {active.linked_goal_title}</span>
                      ) : null}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {ch.steps.map((step) => {
                          const checked = active.completed_step_ids.includes(step.id)
                          return (
                            <label
                              key={step.id}
                              style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-xs)', cursor: 'pointer' }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={busyId === active.id}
                                onChange={() =>
                                  void handleToggleStep(active.id, active.completed_step_ids, step.id)
                                }
                              />
                              <span style={{ textDecoration: checked ? 'line-through' : 'none' }}>
                                {step.title}
                              </span>
                            </label>
                          )
                        })}
                      </div>
                      <div className={styles.headerActions}>
                        <Button
                          onClick={() => void handleStatusChange(active.id, 'completed')}
                          loading={busyId === active.id}
                        >
                          Mark completed
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => void handleStatusChange(active.id, 'abandoned')}
                          disabled={busyId === active.id}
                        >
                          Leave
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {activeGoals.length > 0 ? (
                        <SelectField
                          label="Link to goal (optional)"
                          value={linkGoalByChallenge[ch.id] ?? ''}
                          onChange={(e) =>
                            setLinkGoalByChallenge((prev) => ({ ...prev, [ch.id]: e.target.value }))
                          }
                        >
                          <option value="">Standalone challenge</option>
                          {activeGoals.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.title}
                            </option>
                          ))}
                        </SelectField>
                      ) : null}
                      <Button
                        onClick={() => void handleJoin(ch.id)}
                        loading={busyId === ch.id}
                      >
                        Join challenge
                      </Button>
                    </div>
                  )}

                  {ch.history.some((h) => h.status !== 'active') ? (
                    <div style={{ marginTop: '12px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      Past runs:{' '}
                      {ch.history
                        .filter((h) => h.status !== 'active')
                        .map((h) => `${h.status} (${formatDateLabel(h.updated_at.slice(0, 10))})`)
                        .join(', ')}
                    </div>
                  ) : null}
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </WorkspaceShell>
  )
}
