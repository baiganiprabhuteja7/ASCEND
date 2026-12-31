'use client'

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { TextareaField } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { createMilestone, updateMilestone } from '@/lib/api/client'
import type { MilestoneRead } from '@/types/api'
import styles from './DomainForms.module.css'

interface MilestoneFormModalProps {
  open: boolean
  goalId: string
  initialMilestone?: MilestoneRead | null
  onClose: () => void
  onSaved: (milestone: MilestoneRead, mode: 'create' | 'edit') => void
}

export function MilestoneFormModal({
  open,
  goalId,
  initialMilestone = null,
  onClose,
  onSaved,
}: MilestoneFormModalProps) {
  const isEdit = Boolean(initialMilestone)
  const [title, setTitle] = useState(initialMilestone?.title ?? '')
  const [description, setDescription] = useState(initialMilestone?.description ?? '')
  const [targetDate, setTargetDate] = useState(initialMilestone?.target_date ?? '')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    const trimmed = title.trim()
    if (trimmed.length < 2) {
      setError('Milestone title must be at least 2 characters.')
      return
    }
    setIsSaving(true)
    try {
      if (isEdit && initialMilestone) {
        const saved = await updateMilestone(initialMilestone.id, {
          title: trimmed,
          description: description.trim(),
          target_date: targetDate ? targetDate : null,
        })
        onSaved(saved, 'edit')
      } else {
        const saved = await createMilestone(goalId, {
          title: trimmed,
          description: description.trim(),
          target_date: targetDate ? targetDate : null,
        })
        onSaved(saved, 'create')
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save milestone.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit milestone' : 'Add milestone'}
      subtitle="Organize your goal into ordered, trackable checkpoints."
      compact
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {error ? <ErrorBanner message={error} /> : null}
        <Input
          label="Milestone title"
          name="milestoneTitle"
          value={title}
          placeholder="e.g. Core API foundation"
          minLength={2}
          maxLength={160}
          required
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextareaField
          label="Description (optional)"
          name="milestoneDescription"
          rows={2}
          value={description}
          placeholder="Key outcome or checkpoint scope"
          maxLength={1000}
          onChange={(event) => setDescription(event.target.value)}
        />
        <Input
          label="Target date (optional)"
          name="milestoneTargetDate"
          type="date"
          value={targetDate}
          onChange={(event) => setTargetDate(event.target.value)}
        />
        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" loading={isSaving}>
            {isEdit ? 'Save milestone' : 'Create milestone'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
