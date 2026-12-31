import { redirect } from 'next/navigation'
import { GoalsWorkspace } from '@/components/domain/GoalsWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerBackend, fetchServerProfile } from '@/lib/api/serverProfile'
import type { GoalRead, GoalStatus, PaginatedResponse } from '@/types/api'

export const dynamic = 'force-dynamic'

const VALID_STATUSES = new Set<GoalStatus>([
  'not_started',
  'in_progress',
  'completed',
  'archived',
])

export default async function GoalsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const { authenticated, profile, error: profileError } = await fetchServerProfile()
  if (!authenticated) {
    redirect('/login?next=/goals')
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
  const requestedStatus =
    sp.status && VALID_STATUSES.has(sp.status as GoalStatus)
      ? (sp.status as GoalStatus)
      : undefined
  const query = requestedStatus
    ? `/goals?status=${requestedStatus}&include_archived=${requestedStatus === 'archived'}&limit=12&offset=0`
    : '/goals?limit=12&offset=0'

  const goalsRes = await fetchServerBackend<PaginatedResponse<GoalRead>>(query)
  if (goalsRes.error || !goalsRes.data) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={goalsRes.error ?? 'Could not load goals.'} />
      </main>
    )
  }

  return (
    <GoalsWorkspace
      profile={profile}
      initialPage={goalsRes.data}
      initialStatusFilter={requestedStatus ?? 'active'}
    />
  )
}
