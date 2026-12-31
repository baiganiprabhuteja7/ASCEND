import { redirect } from 'next/navigation'
import { DashboardWorkspace } from '@/components/domain/DashboardWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerBackend, fetchServerProfile } from '@/lib/api/serverProfile'
import type { DashboardSummaryRead } from '@/types/api'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const { authenticated, profile, error: profileError } = await fetchServerProfile()

  if (!authenticated) {
    redirect('/login?next=/dashboard')
  }

  if (profileError || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner
          message={
            profileError ?? 'Could not load your workspace profile. Ensure the backend API is running.'
          }
        />
      </main>
    )
  }

  if (!profile.onboarding_completed) {
    redirect('/onboarding')
  }

  const summaryRes = await fetchServerBackend<DashboardSummaryRead>('/dashboard/summary')
  if (summaryRes.error || !summaryRes.data) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner
          message={
            summaryRes.error ?? 'Could not load dashboard metrics from the backend service.'
          }
        />
      </main>
    )
  }

  return <DashboardWorkspace profile={profile} initialSummary={summaryRes.data} />
}
