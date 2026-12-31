'use client'

import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Icon } from '@/components/ui/Icon'
import { LoadingState } from '@/components/ui/LoadingState'
import { Modal } from '@/components/ui/Modal'
import { generateGoalPlan } from '@/lib/api/client'
import { formatDateLabel, formatMinutes } from '@/lib/workspace'
import type { PlanGenerateResponse } from '@/types/api'
import styles from './DomainForms.module.css'

interface PlanGeneratorModalProps {
  open: boolean
  goalId: string
  goalTitle: string
  onClose: () => void
  onApplied: (result: PlanGenerateResponse) => void
}

export function PlanGeneratorModal({
  open,
  goalId,
  goalTitle,
  onClose,
  onApplied,
}: PlanGeneratorModalProps) {
  const [preview, setPreview] = useState<PlanGenerateResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [applying, setApplying] = useState(false)
  const [allowConflicts, setAllowConflicts] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    generateGoalPlan(goalId, { preview_only: true })
      .then((res) => {
        if (!cancelled) setPreview(res)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to preview deterministic plan.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, goalId])

  async function handleApprove() {
    if (!preview) return
    setApplying(true)
    setError('')
    try {
      const applied = await generateGoalPlan(goalId, {
        confirm_replace: true,
        preview_only: false,
        allow_conflicts: allowConflicts,
      })
      onApplied(applied)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply generated plan.')
    } finally {
      setApplying(false)
    }
  }

  const hasBlockingErrors = Boolean(preview?.conflicts.some((c) => c.severity === 'error'))

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Rule-Based Plan Preview — ${goalTitle}`}
      subtitle="Deterministic Python scheduler: preserves completed & manual tasks, respects weekly capacity."
    >
      <div className={styles.form}>
        {error ? <ErrorBanner message={error} /> : null}
        {loading ? <LoadingState label="Computing deterministic milestones and capacity slots…" /> : null}

        {!loading && preview ? (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <Badge tone="accent">Rule pack: {preview.rule_pack_key}</Badge>
              <Badge tone="success">
                Preserved: {preview.diff.preserved_completed_count} completed ·{' '}
                {preview.diff.preserved_manual_count} manual
              </Badge>
              <Badge>New scheduled: {preview.diff.created_tasks_count}</Badge>
              {preview.diff.archived_generated_count > 0 ? (
                <Badge tone="warning">Superseded: {preview.diff.archived_generated_count}</Badge>
              ) : null}
              {preview.diff.unscheduled_tasks_count > 0 ? (
                <Badge tone="danger">Unscheduled: {preview.diff.unscheduled_tasks_count}</Badge>
              ) : null}
            </div>

            {preview.conflicts.length > 0 ? (
              <div
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-3)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <strong>Scheduling Conflicts & Capacity Warnings</strong>
                {preview.conflicts.map((c, idx) => (
                  <div key={`${c.code}-${idx}`} style={{ fontSize: 'var(--text-xs)' }}>
                    <Badge tone={c.severity === 'error' ? 'danger' : 'warning'}>{c.code}</Badge>{' '}
                    <span>{c.message}</span>
                  </div>
                ))}
                {hasBlockingErrors ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', fontSize: 'var(--text-xs)' }}>
                    <input
                      type="checkbox"
                      checked={allowConflicts}
                      onChange={(e) => setAllowConflicts(e.target.checked)}
                    />
                    <span>
                      Allow saving plan with unscheduled overflow tasks (schedule later from Planner).
                    </span>
                  </label>
                ) : null}
              </div>
            ) : null}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '260px', overflowY: 'auto' }}>
              <strong style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                Proposed Tasks & Reasons
              </strong>
              {preview.tasks.map((t, idx) => (
                <div
                  key={`${t.title}-${idx}`}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 'var(--text-xs)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
                    <strong>{t.title}</strong>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <Badge
                        tone={
                          t.action === 'preserve'
                            ? 'success'
                            : t.action === 'archive'
                              ? 'warning'
                              : t.action === 'unscheduled'
                                ? 'danger'
                                : 'accent'
                        }
                      >
                        {t.action}
                      </Badge>
                      <span>{formatMinutes(t.estimated_minutes)}</span>
                    </div>
                  </div>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {t.scheduled_date ? `Scheduled: ${formatDateLabel(t.scheduled_date)}` : 'Unscheduled'} · {t.reason}
                  </span>
                </div>
              ))}
            </div>

            <div className={styles.actions}>
              <Button variant="secondary" onClick={onClose} disabled={applying}>
                Cancel
              </Button>
              <Button
                onClick={() => void handleApprove()}
                loading={applying}
                disabled={hasBlockingErrors && !allowConflicts}
              >
                <Icon name="check" size={14} />
                {preview.requires_confirmation ? 'Confirm Non-Destructive Regeneration' : 'Approve & Save Plan'}
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  )
}
