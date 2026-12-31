'use client'

import Link from 'next/link'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { PriorityBadge, StatusBadge } from '@/components/ui/StatusBadge'
import { formatDateLabel, formatMinutes } from '@/lib/workspace'
import type { GoalRead } from '@/types/api'
import styles from './GoalCard.module.css'

interface GoalCardProps {
  goal: GoalRead
  onEdit?: (goal: GoalRead) => void
  onArchive?: (goal: GoalRead) => void
  onRestore?: (goal: GoalRead) => void
}

export function GoalCard({ goal, onEdit, onArchive, onRestore }: GoalCardProps) {
  const isArchived = goal.status === 'archived'

  return (
    <Card className={styles.card}>
      <div className={styles.top}>
        <div className={styles.badges}>
          <StatusBadge status={goal.status} />
          <PriorityBadge priority={goal.priority} />
          <Badge>{goal.category}</Badge>
        </div>
        {goal.overdue_tasks > 0 ? (
          <Badge tone="danger">{goal.overdue_tasks} overdue</Badge>
        ) : null}
      </div>

      <div>
        <Link href={`/goals/${goal.id}`} className={styles.titleLink}>
          {goal.title}
        </Link>
        {goal.description ? <p className={styles.desc}>{goal.description}</p> : null}
      </div>

      <ProgressBar
        value={goal.progress_percent}
        label={
          goal.total_tasks === 0
            ? 'No tasks yet'
            : `${goal.completed_tasks} of ${goal.total_tasks} tasks`
        }
        summaryText={`${goal.progress_percent}%`}
        tone={goal.status === 'completed' ? 'success' : 'accent'}
      />

      <div className={styles.meta}>
        <span className={styles.metaItem}>
          <Icon name="calendar" size={13} />
          {goal.target_date ? formatDateLabel(goal.target_date) : 'No deadline'}
        </span>
        <span className={styles.metaItem}>
          <Icon name="clock" size={13} />
          {goal.weekly_available_hours}h/wk
          {goal.estimated_minutes_total > 0
            ? ` · ${formatMinutes(goal.estimated_minutes_total)} planned`
            : ''}
        </span>
        <span className={styles.metaItem}>
          <Icon name="layers" size={13} />
          {goal.milestone_count} milestone{goal.milestone_count === 1 ? '' : 's'}
        </span>
      </div>

      <div className={styles.actions}>
        <Link href={`/goals/${goal.id}`}>
          <Button variant="secondary">
            Open workspace
            <Icon name="arrowRight" size={14} />
          </Button>
        </Link>

        <div className={styles.actionGroup}>
          {!isArchived && onEdit ? (
            <Button
              variant="ghost"
              aria-label={`Edit goal ${goal.title}`}
              onClick={() => onEdit(goal)}
            >
              <Icon name="edit" size={14} />
              Edit
            </Button>
          ) : null}
          {!isArchived && onArchive ? (
            <Button
              variant="ghost"
              aria-label={`Archive goal ${goal.title}`}
              onClick={() => onArchive(goal)}
            >
              <Icon name="archive" size={14} />
              Archive
            </Button>
          ) : null}
          {isArchived && onRestore ? (
            <Button
              variant="secondary"
              aria-label={`Restore goal ${goal.title}`}
              onClick={() => onRestore(goal)}
            >
              <Icon name="rotateCcw" size={14} />
              Restore
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  )
}
