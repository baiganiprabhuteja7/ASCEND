'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { SelectField, TextareaField } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { createTask, fetchGoalWorkspace, updateTask } from '@/lib/api/client'
import type { GoalRead, MilestoneRead, TaskPriority, TaskRead } from '@/types/api'
import styles from './DomainForms.module.css'

interface TaskFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (task: TaskRead, mode: 'create' | 'edit') => void
  goals: GoalRead[]
  defaultGoalId?: string
  defaultMilestoneId?: string
  initialTask?: TaskRead | null
  initialMilestones?: MilestoneRead[]
  initialDependencyCandidates?: TaskRead[]
}

export function TaskFormModal({
  open,
  onClose,
  onSaved,
  goals,
  defaultGoalId,
  defaultMilestoneId,
  initialTask = null,
  initialMilestones,
  initialDependencyCandidates,
}: TaskFormModalProps) {
  const isEdit = Boolean(initialTask)
  const fallbackGoalId = initialTask?.goal_id ?? defaultGoalId ?? goals[0]?.id ?? ''
  const [goalId, setGoalId] = useState(fallbackGoalId)
  const [milestoneId, setMilestoneId] = useState(
    initialTask?.milestone_id ?? defaultMilestoneId ?? '',
  )
  const [dependsOnId, setDependsOnId] = useState(initialTask?.depends_on_task_id ?? '')
  const [title, setTitle] = useState(initialTask?.title ?? '')
  const [description, setDescription] = useState(initialTask?.description ?? '')
  const [priority, setPriority] = useState<TaskPriority>(initialTask?.priority ?? 'medium')
  const [status, setStatus] = useState<'todo' | 'in_progress' | 'completed'>(
    initialTask && initialTask.status !== 'archived' ? initialTask.status : 'todo',
  )
  const [scheduledDate, setScheduledDate] = useState(initialTask?.scheduled_date ?? '')
  const [dueDate, setDueDate] = useState(initialTask?.due_date ?? '')
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    initialTask?.estimated_minutes ? String(initialTask.estimated_minutes) : '',
  )
  const [actualMinutes, setActualMinutes] = useState(
    initialTask?.actual_minutes ? String(initialTask.actual_minutes) : '',
  )
  const [completionCriteria, setCompletionCriteria] = useState(
    initialTask?.completion_criteria ?? '',
  )
  const [milestones, setMilestones] = useState<MilestoneRead[]>(initialMilestones ?? [])
  const [depCandidates, setDepCandidates] = useState<TaskRead[]>(initialDependencyCandidates ?? [])
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open || !goalId) return undefined
    if (
      initialMilestones &&
      initialDependencyCandidates &&
      goalId === (initialTask?.goal_id ?? defaultGoalId)
    ) {
      return undefined
    }
    const controller = new AbortController()
    void fetchGoalWorkspace(goalId, controller.signal)
      .then((ws) => {
        setMilestones(ws.milestones)
        setDepCandidates(ws.tasks.filter((t) => t.status !== 'archived'))
      })
      .catch(() => {
        // Non-blocking fallback when offline or aborted
      })
    return () => controller.abort()
  }, [open, goalId, initialMilestones, initialDependencyCandidates, initialTask?.goal_id, defaultGoalId])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    const trimmedTitle = title.trim()
    if (trimmedTitle.length < 3) {
      setError('Task title must be at least 3 characters.')
      return
    }
    if (!goalId) {
      setError('Select a goal for this task.')
      return
    }

    let parsedEst: number | null = null
    if (estimatedMinutes.trim()) {
      parsedEst = Number(estimatedMinutes)
      if (!Number.isInteger(parsedEst) || parsedEst < 1 || parsedEst > 1440) {
        setError('Estimated minutes must be a whole number between 1 and 1440.')
        return
      }
    }

    let parsedActual: number | null = null
    if (actualMinutes.trim()) {
      parsedActual = Number(actualMinutes)
      if (!Number.isInteger(parsedActual) || parsedActual < 1 || parsedActual > 1440) {
        setError('Actual minutes must be a whole number between 1 and 1440.')
        return
      }
    }

    setIsSaving(true)
    try {
      if (isEdit && initialTask) {
        const saved = await updateTask(initialTask.id, {
          goal_id: goalId,
          milestone_id: milestoneId || null,
          depends_on_task_id: dependsOnId || null,
          title: trimmedTitle,
          description: description.trim(),
          priority,
          status,
          scheduled_date: scheduledDate || null,
          due_date: dueDate || null,
          estimated_minutes: parsedEst,
          actual_minutes: parsedActual,
          completion_criteria: completionCriteria.trim() || null,
        })
        onSaved(saved, 'edit')
      } else {
        const saved = await createTask({
          goal_id: goalId,
          milestone_id: milestoneId || null,
          depends_on_task_id: dependsOnId || null,
          title: trimmedTitle,
          description: description.trim(),
          priority,
          status: status === 'in_progress' ? 'in_progress' : 'todo',
          scheduled_date: scheduledDate || null,
          due_date: dueDate || null,
          estimated_minutes: parsedEst,
          completion_criteria: completionCriteria.trim() || null,
        })
        onSaved(saved, 'create')
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save task.')
    } finally {
      setIsSaving(false)
    }
  }

  const availableDeps = depCandidates.filter(
    (item) => item.id !== initialTask?.id && item.status !== 'archived',
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit task' : 'Create task'}
      subtitle="Attach tasks cleanly to a goal, milestone, schedule, and prerequisite."
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {error ? <ErrorBanner message={error} /> : null}

        <Input
          label="Task title"
          name="taskTitle"
          value={title}
          placeholder="e.g. Implement CRUD endpoints and unit tests"
          minLength={3}
          maxLength={160}
          required
          onChange={(event) => setTitle(event.target.value)}
        />

        <div className={styles.rowTwo}>
          <SelectField
            label="Goal"
            name="taskGoal"
            value={goalId}
            onChange={(event) => {
              setGoalId(event.target.value)
              setMilestoneId('')
              setDependsOnId('')
            }}
            required
          >
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </SelectField>

          <SelectField
            label="Milestone (optional)"
            name="taskMilestone"
            value={milestoneId}
            onChange={(event) => setMilestoneId(event.target.value)}
          >
            <option value="">No milestone</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.sequence}. {m.title}
              </option>
            ))}
          </SelectField>
        </div>

        <div className={styles.rowTwo}>
          <SelectField
            label="Priority"
            name="taskPriority"
            value={priority}
            onChange={(event) => setPriority(event.target.value as TaskPriority)}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </SelectField>

          <SelectField
            label="Status"
            name="taskStatus"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as 'todo' | 'in_progress' | 'completed')
            }
          >
            <option value="todo">To do</option>
            <option value="in_progress">In progress</option>
            {isEdit ? <option value="completed">Completed</option> : null}
          </SelectField>
        </div>

        <div className={styles.rowTwo}>
          <Input
            label="Scheduled date"
            name="scheduledDate"
            type="date"
            value={scheduledDate}
            onChange={(event) => setScheduledDate(event.target.value)}
          />
          <Input
            label="Due date"
            name="dueDate"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </div>

        <div className={styles.rowTwo}>
          <Input
            label="Estimated minutes"
            name="estimatedMinutes"
            type="number"
            min={1}
            max={1440}
            placeholder="e.g. 45"
            value={estimatedMinutes}
            onChange={(event) => setEstimatedMinutes(event.target.value)}
          />

          {isEdit ? (
            <Input
              label="Actual minutes (optional)"
              name="actualMinutes"
              type="number"
              min={1}
              max={1440}
              placeholder="e.g. 50"
              value={actualMinutes}
              onChange={(event) => setActualMinutes(event.target.value)}
            />
          ) : (
            <SelectField
              label="Depends on task (optional)"
              name="dependsOnTask"
              value={dependsOnId}
              onChange={(event) => setDependsOnId(event.target.value)}
            >
              <option value="">No prerequisite</option>
              {availableDeps.map((dep) => (
                <option key={dep.id} value={dep.id}>
                  {dep.title}
                </option>
              ))}
            </SelectField>
          )}
        </div>

        {isEdit ? (
          <SelectField
            label="Depends on task (optional)"
            name="dependsOnTask"
            value={dependsOnId}
            onChange={(event) => setDependsOnId(event.target.value)}
          >
            <option value="">No prerequisite</option>
            {availableDeps.map((dep) => (
              <option key={dep.id} value={dep.id}>
                {dep.title}
              </option>
            ))}
          </SelectField>
        ) : null}

        <TextareaField
          label="Description (optional)"
          name="taskDescription"
          rows={2}
          value={description}
          placeholder="Notes or scope details for this task"
          maxLength={2000}
          onChange={(event) => setDescription(event.target.value)}
        />

        <Input
          label="Completion criteria (optional)"
          name="completionCriteria"
          value={completionCriteria}
          placeholder="Observable proof that this task is done"
          maxLength={1000}
          onChange={(event) => setCompletionCriteria(event.target.value)}
        />

        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" loading={isSaving}>
            {isEdit ? 'Save task' : 'Create task'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
