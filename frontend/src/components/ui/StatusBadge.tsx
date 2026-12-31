import type { GoalPriority, GoalStatus, TaskPriority, TaskStatus } from '@/types/api'
import { Badge, type BadgeProps } from './Badge'

const STATUS_META: Record<
  GoalStatus | TaskStatus,
  { label: string; tone: NonNullable<BadgeProps['tone']> }
> = {
  not_started: { label: 'Not started', tone: 'default' },
  todo: { label: 'To do', tone: 'default' },
  in_progress: { label: 'In progress', tone: 'accent' },
  completed: { label: 'Completed', tone: 'success' },
  archived: { label: 'Archived', tone: 'default' },
}

const PRIORITY_META: Record<
  GoalPriority | TaskPriority,
  { label: string; tone: NonNullable<BadgeProps['tone']> }
> = {
  low: { label: 'Low', tone: 'default' },
  medium: { label: 'Medium', tone: 'accent' },
  high: { label: 'High', tone: 'warning' },
  critical: { label: 'Critical', tone: 'danger' },
}

export function StatusBadge({ status }: { status: GoalStatus | TaskStatus }) {
  const meta = STATUS_META[status] ?? { label: status, tone: 'default' }
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}

export function PriorityBadge({ priority }: { priority: GoalPriority | TaskPriority }) {
  const meta = PRIORITY_META[priority] ?? { label: priority, tone: 'default' }
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}
