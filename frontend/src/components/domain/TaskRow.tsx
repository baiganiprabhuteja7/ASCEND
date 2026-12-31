'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { PriorityBadge, StatusBadge } from '@/components/ui/StatusBadge'
import { formatDateLabel, formatMinutes } from '@/lib/workspace'
import type { TaskRead } from '@/types/api'
import styles from './TaskRow.module.css'

interface TaskRowProps {
  task: TaskRead
  todayIso?: string
  showGoalLink?: boolean
  onToggleComplete: (task: TaskRead) => Promise<void> | void
  onReschedule?: (
    task: TaskRead,
    scheduledDate: string | null,
    dueDate: string | null,
  ) => Promise<void> | void
  onEdit?: (task: TaskRead) => void
  onArchive?: (task: TaskRead) => void
  onRestore?: (task: TaskRead) => void
  onDelete?: (task: TaskRead) => void
}

export function TaskRow({
  task,
  todayIso,
  showGoalLink = true,
  onToggleComplete,
  onReschedule,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: TaskRowProps) {
  const isCompleted = task.status === 'completed'
  const isArchived = task.status === 'archived'
  const [reschedOpen, setReschedOpen] = useState(false)
  const [nextScheduled, setNextScheduled] = useState(task.scheduled_date ?? '')
  const [nextDue, setNextDue] = useState(task.due_date ?? '')
  const [busy, setBusy] = useState(false)

  async function handleToggle() {
    setBusy(true)
    try {
      await onToggleComplete(task)
    } finally {
      setBusy(false)
    }
  }

  async function submitReschedule(sched: string | null, due: string | null) {
    if (!onReschedule) return
    setBusy(true)
    try {
      await onReschedule(task, sched, due)
      setReschedOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`${styles.row} ${task.is_overdue ? styles.rowOverdue : ''}`}>
      <div className={styles.left}>
        {!isArchived ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={isCompleted}
            aria-label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
            disabled={busy}
            className={`${styles.checkBtn} ${isCompleted ? styles.checkBtnCompleted : ''}`}
            onClick={() => void handleToggle()}
          >
            {isCompleted ? <Icon name="check" size={14} /> : null}
          </button>
        ) : null}

        <div className={styles.body}>
          <div className={styles.titleRow}>
            <span className={`${styles.title} ${isCompleted ? styles.titleCompleted : ''}`}>
              {task.title}
            </span>
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            {task.is_overdue ? <Badge tone="danger">Overdue</Badge> : null}
            <Badge>{task.origin === 'manual' ? 'Manual' : 'Plan'}</Badge>
          </div>

          {task.completion_criteria ? (
            <p className={styles.criteria}>Done when: {task.completion_criteria}</p>
          ) : task.description ? (
            <p className={styles.criteria}>{task.description}</p>
          ) : null}

          <div className={styles.meta}>
            {showGoalLink && task.goal_title ? (
              <Link href={`/goals/${task.goal_id}`} className={styles.goalLink}>
                {task.goal_title}
              </Link>
            ) : null}
            {task.milestone_title ? <span>Milestone: {task.milestone_title}</span> : null}
            {task.depends_on_title ? <span>After: {task.depends_on_title}</span> : null}
            {task.scheduled_date ? (
              <span>Scheduled: {formatDateLabel(task.scheduled_date)}</span>
            ) : null}
            {task.due_date ? <span>Due: {formatDateLabel(task.due_date)}</span> : null}
            {task.estimated_minutes ? (
              <span>Est: {formatMinutes(task.estimated_minutes)}</span>
            ) : null}
            {task.actual_minutes ? (
              <span>Actual: {formatMinutes(task.actual_minutes)}</span>
            ) : null}
          </div>

          {reschedOpen && onReschedule ? (
            <div className={styles.reschedPanel}>
              <label className={styles.smallLabel}>
                Scheduled date
                <input
                  type="date"
                  className={styles.dateInput}
                  value={nextScheduled}
                  onChange={(e) => setNextScheduled(e.target.value)}
                />
              </label>
              <label className={styles.smallLabel}>
                Due date
                <input
                  type="date"
                  className={styles.dateInput}
                  value={nextDue}
                  onChange={(e) => setNextDue(e.target.value)}
                />
              </label>
              {todayIso ? (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void submitReschedule(
                      todayIso,
                      nextDue && nextDue >= todayIso ? nextDue : todayIso,
                    )
                  }
                >
                  Move to Today
                </Button>
              ) : null}
              <Button
                loading={busy}
                onClick={() => void submitReschedule(nextScheduled || null, nextDue || null)}
              >
                Save dates
              </Button>
              <Button variant="ghost" onClick={() => setReschedOpen(false)}>
                Cancel
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <div className={styles.actions}>
        {!isArchived && onReschedule ? (
          <Button
            variant="ghost"
            aria-label={`Reschedule ${task.title}`}
            onClick={() => setReschedOpen((cur) => !cur)}
          >
            <Icon name="calendar" size={14} />
            Reschedule
          </Button>
        ) : null}
        {!isArchived && onEdit ? (
          <Button variant="ghost" aria-label={`Edit ${task.title}`} onClick={() => onEdit(task)}>
            <Icon name="edit" size={14} />
            Edit
          </Button>
        ) : null}
        {!isArchived && onArchive ? (
          <Button
            variant="ghost"
            aria-label={`Archive ${task.title}`}
            onClick={() => onArchive(task)}
          >
            <Icon name="archive" size={14} />
            Archive
          </Button>
        ) : null}
        {isArchived && onRestore ? (
          <Button
            variant="secondary"
            aria-label={`Restore ${task.title}`}
            onClick={() => onRestore(task)}
          >
            <Icon name="rotateCcw" size={14} />
            Restore
          </Button>
        ) : null}
        {onDelete ? (
          <Button
            variant="ghost"
            aria-label={`Delete ${task.title}`}
            onClick={() => onDelete(task)}
          >
            <Icon name="trash" size={14} />
          </Button>
        ) : null}
      </div>
    </div>
  )
}
