import { redirect } from 'next/navigation'
import { PortfolioWorkspace } from '@/components/domain/PortfolioWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerBackend, fetchServerProfile } from '@/lib/api/serverProfile'
import type { GoalRead, PaginatedResponse, PortfolioSummaryRead } from '@/types/api'

export const dynamic = 'force-dynamic'

export default async function PortfolioPage() {
  const { authenticated, profile, error: profileError } = await fetchServerProfile()
  if (!authenticated) redirect('/login?next=%2Fportfolio')
  if (profileError || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={profileError ?? 'Could not load profile.'} />
      </main>
    )
  }
  if (!profile.onboarding_completed) redirect('/onboarding')

  const [portfolioRes, goalsRes] = await Promise.all([
    fetchServerBackend<PortfolioSummaryRead>('/portfolio/summary'),
    fetchServerBackend<PaginatedResponse<GoalRead>>('/goals?limit=100'),
  ])

  if (portfolioRes.error || !portfolioRes.data) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={portfolioRes.error ?? 'Could not load portfolio.'} />
      </main>
    )
  }

  return (
    <PortfolioWorkspace
      profile={profile}
      initialPortfolio={portfolioRes.data}
      goals={goalsRes.data?.items ?? []}
    />
  )
}
