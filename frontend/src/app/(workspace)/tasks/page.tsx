import { redirect } from 'next/navigation'
import { TasksWorkspace } from '@/components/domain/TasksWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerBackend, fetchServerProfile } from '@/lib/api/serverProfile'
import { getLocalTodayIso } from '@/lib/workspace'
import type { GoalRead, PaginatedResponse, TaskRead, TaskView } from '@/types/api'

export const dynamic = 'force-dynamic'

const VALID_VIEWS = new Set<TaskView>([
  'all',
  'today',
  'week',
  'upcoming',
  'overdue',
  'completed',
  'archived',
])

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>
}) {
  const { authenticated, profile, error: profileError } = await fetchServerProfile()
  if (!authenticated) {
    redirect('/login?next=/tasks')
  }
  if (profileError || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={profileError ?? 'Could not load your profile.'} />
      </main>
    )
  }
  if (!profile.onboarding_completed) {
    redirect('/onboarding')
  }

  const sp = await searchParams
  const view: TaskView =
    sp.view && VALID_VIEWS.has(sp.view as TaskView) ? (sp.view as TaskView) : 'all'

  const [tasksRes, goalsRes] = await Promise.all([
    fetchServerBackend<PaginatedResponse<TaskRead>>(`/tasks?view=${view}&limit=20&offset=0`),
    fetchServerBackend<PaginatedResponse<GoalRead>>('/goals?limit=100&offset=0'),
  ])

  if (tasksRes.error || !tasksRes.data || goalsRes.error || !goalsRes.data) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={tasksRes.error ?? goalsRes.error ?? 'Could not load tasks.'} />
      </main>
    )
  }

  return (
    <TasksWorkspace
      profile={profile}
      initialPage={tasksRes.data}
      goals={goalsRes.data.items}
      initialView={view}
      todayIso={getLocalTodayIso(profile.timezone)}
    />
  )
}
