'use client'

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { SelectField, TextareaField } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { createGoal, updateGoal } from '@/lib/api/client'
import { GOAL_CATEGORIES, LEARNING_STYLES, SKILL_LEVELS } from '@/lib/workspace'
import type { GoalPriority, GoalRead, ProfileRead } from '@/types/api'
import styles from './DomainForms.module.css'

interface GoalFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (goal: GoalRead, mode: 'create' | 'edit') => void
  initialGoal?: GoalRead | null
  profileDefaults?: Pick<
    ProfileRead,
    'default_weekly_hours' | 'default_skill_level' | 'preferred_learning_style' | 'default_constraints'
  >
}

export function GoalFormModal({
  open,
  onClose,
  onSaved,
  initialGoal = null,
  profileDefaults,
}: GoalFormModalProps) {
  const isEdit = Boolean(initialGoal)
  const [title, setTitle] = useState(initialGoal?.title ?? '')
  const [description, setDescription] = useState(initialGoal?.description ?? '')
  const [category, setCategory] = useState(initialGoal?.category ?? GOAL_CATEGORIES[0])
  const [priority, setPriority] = useState<GoalPriority>(initialGoal?.priority ?? 'medium')
  const [skillLevel, setSkillLevel] = useState(
    initialGoal?.skill_level ?? profileDefaults?.default_skill_level ?? 'beginner',
  )
  const [targetDate, setTargetDate] = useState(initialGoal?.target_date ?? '')
  const [weeklyHours, setWeeklyHours] = useState(
    String(initialGoal?.weekly_available_hours ?? profileDefaults?.default_weekly_hours ?? 5),
  )
  const [learningStyle, setLearningStyle] = useState(
    initialGoal?.learning_preferences ?? profileDefaults?.preferred_learning_style ?? 'mixed',
  )
  const [constraints, setConstraints] = useState(
    initialGoal?.learning_constraints ?? profileDefaults?.default_constraints ?? '',
  )
  const [status, setStatus] = useState<'not_started' | 'in_progress' | 'completed'>(
    initialGoal && initialGoal.status !== 'archived' ? initialGoal.status : 'not_started',
  )
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    const trimmedTitle = title.trim()
    if (trimmedTitle.length < 3) {
      setError('Goal title must be at least 3 characters.')
      return
    }
    const parsedHours = Number(weeklyHours)
    if (!Number.isInteger(parsedHours) || parsedHours < 1 || parsedHours > 168) {
      setError('Weekly available hours must be a whole number between 1 and 168.')
      return
    }

    setIsSaving(true)
    try {
      if (isEdit && initialGoal) {
        const saved = await updateGoal(initialGoal.id, {
          title: trimmedTitle,
          description: description.trim(),
          category,
          priority,
          skill_level: skillLevel,
          target_date: targetDate ? targetDate : null,
          weekly_available_hours: parsedHours,
          learning_preferences: learningStyle,
          learning_constraints: constraints.trim(),
          status,
        })
        onSaved(saved, 'edit')
      } else {
        const saved = await createGoal({
          title: trimmedTitle,
          description: description.trim(),
          category,
          priority,
          skill_level: skillLevel,
          target_date: targetDate ? targetDate : null,
          weekly_available_hours: parsedHours,
          learning_preferences: learningStyle,
          learning_constraints: constraints.trim(),
        })
        onSaved(saved, 'create')
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save goal.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit goal' : 'Create a new goal'}
      subtitle="Define your target outcome, capacity, and constraints cleanly."
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {error ? <ErrorBanner message={error} /> : null}

        <Input
          label="Goal title"
          name="title"
          value={title}
          placeholder="e.g. Build production FastAPI services"
          minLength={3}
          maxLength={120}
          required
          onChange={(event) => setTitle(event.target.value)}
        />

        <TextareaField
          label="Description"
          name="description"
          value={description}
          placeholder="Clarify what success looks like when this goal is complete."
          maxLength={2000}
          onChange={(event) => setDescription(event.target.value)}
        />

        <div className={styles.rowTwo}>
          <SelectField
            label="Category"
            name="category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {GOAL_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </SelectField>

          <SelectField
            label="Priority"
            name="priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value as GoalPriority)}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </SelectField>
        </div>

        <div className={styles.rowTwo}>
          <SelectField
            label="Starting skill level"
            name="skillLevel"
            value={skillLevel}
            onChange={(event) => setSkillLevel(event.target.value)}
          >
            {SKILL_LEVELS.map((lvl) => (
              <option key={lvl.value} value={lvl.value}>
                {lvl.label}
              </option>
            ))}
          </SelectField>

          <Input
            label="Weekly available hours"
            name="weeklyHours"
            type="number"
            min={1}
            max={168}
            value={weeklyHours}
            onChange={(event) => setWeeklyHours(event.target.value)}
            required
          />
        </div>

        <div className={styles.rowTwo}>
          <Input
            label="Target completion date"
            name="targetDate"
            type="date"
            value={targetDate}
            onChange={(event) => setTargetDate(event.target.value)}
          />

          <SelectField
            label="Learning style"
            name="learningPreferences"
            value={learningStyle}
            onChange={(event) => setLearningStyle(event.target.value)}
          >
            {LEARNING_STYLES.map((style) => (
              <option key={style.value} value={style.value}>
                {style.label}
              </option>
            ))}
          </SelectField>
        </div>

        {isEdit ? (
          <SelectField
            label="Status"
            name="status"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as 'not_started' | 'in_progress' | 'completed')
            }
          >
            <option value="not_started">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
          </SelectField>
        ) : null}

        <TextareaField
          label="Learning constraints (optional)"
          name="constraints"
          rows={2}
          value={constraints}
          placeholder="e.g. Weeknights only, 45-minute focused sessions"
          maxLength={1000}
          onChange={(event) => setConstraints(event.target.value)}
        />

        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" loading={isSaving}>
            {isEdit ? 'Save changes' : 'Create goal'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
