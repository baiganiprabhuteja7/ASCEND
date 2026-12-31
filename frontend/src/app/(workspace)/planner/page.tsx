import { redirect } from 'next/navigation'
import { PlannerWorkspace } from '@/components/domain/PlannerWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerBackend, fetchServerProfile } from '@/lib/api/serverProfile'
import type { PlannerResponse } from '@/types/api'

export const dynamic = 'force-dynamic'

export default async function PlannerPage() {
  const { authenticated, profile, error: profileError } = await fetchServerProfile()
  if (!authenticated) redirect('/login?next=%2Fplanner')
  if (profileError || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={profileError ?? 'Could not load profile.'} />
      </main>
    )
  }
  if (!profile.onboarding_completed) redirect('/onboarding')

  const { data, error } = await fetchServerBackend<PlannerResponse>('/planner?scale=week')
  if (error || !data) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={error ?? 'Could not load planner.'} />
      </main>
    )
  }

  return <PlannerWorkspace profile={profile} initialPlanner={data} />
}
