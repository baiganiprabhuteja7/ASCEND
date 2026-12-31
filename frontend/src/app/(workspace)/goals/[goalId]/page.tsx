import { notFound, redirect } from 'next/navigation'
import { GoalDetailWorkspace } from '@/components/domain/GoalDetailWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerBackend, fetchServerProfile } from '@/lib/api/serverProfile'
import { getLocalTodayIso } from '@/lib/workspace'
import type { GoalWorkspaceRead } from '@/types/api'

export const dynamic = 'force-dynamic'

export default async function GoalDetailPage({
  params,
}: {
  params: Promise<{ goalId: string }>
}) {
  const { goalId } = await params
  const { authenticated, profile, error: profileError } = await fetchServerProfile()
  if (!authenticated) {
    redirect(`/login?next=/goals/${goalId}`)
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

  const wsRes = await fetchServerBackend<GoalWorkspaceRead>(`/goals/${goalId}/workspace`)
  if (wsRes.status === 404) {
    notFound()
  }
  if (wsRes.error || !wsRes.data) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={wsRes.error ?? 'Could not load goal workspace.'} />
      </main>
    )
  }

  return (
    <GoalDetailWorkspace
      profile={profile}
      initialWorkspace={wsRes.data}
      todayIso={getLocalTodayIso(profile.timezone)}
    />
  )
}
