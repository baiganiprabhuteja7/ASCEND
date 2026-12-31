import { redirect } from 'next/navigation'
import { ProgressWorkspace } from '@/components/domain/ProgressWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerBackend, fetchServerProfile } from '@/lib/api/serverProfile'
import type { AnalyticsOverviewResponse } from '@/types/api'

export const dynamic = 'force-dynamic'

export default async function ProgressPage() {
  const { authenticated, profile, error: profileError } = await fetchServerProfile()
  if (!authenticated) redirect('/login?next=%2Fprogress')
  if (profileError || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={profileError ?? 'Could not load profile.'} />
      </main>
    )
  }
  if (!profile.onboarding_completed) redirect('/onboarding')

  const { data, error } = await fetchServerBackend<AnalyticsOverviewResponse>('/analytics/overview?weeks=8')
  if (error || !data) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={error ?? 'Could not load analytics.'} />
      </main>
    )
  }

  return <ProgressWorkspace profile={profile} initialOverview={data} />
}
