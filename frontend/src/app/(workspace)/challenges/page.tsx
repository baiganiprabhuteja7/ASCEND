import { redirect } from 'next/navigation'
import { ChallengesWorkspace } from '@/components/domain/ChallengesWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerBackend, fetchServerProfile } from '@/lib/api/serverProfile'
import type { ChallengeWithParticipationRead, GoalRead, PaginatedResponse } from '@/types/api'

export const dynamic = 'force-dynamic'

export default async function ChallengesPage() {
  const { authenticated, profile, error: profileError } = await fetchServerProfile()
  if (!authenticated) redirect('/login?next=%2Fchallenges')
  if (profileError || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={profileError ?? 'Could not load profile.'} />
      </main>
    )
  }
  if (!profile.onboarding_completed) redirect('/onboarding')

  const [challengesRes, goalsRes] = await Promise.all([
    fetchServerBackend<ChallengeWithParticipationRead[]>('/challenges'),
    fetchServerBackend<PaginatedResponse<GoalRead>>('/goals?limit=100'),
  ])

  if (challengesRes.error || !challengesRes.data) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={challengesRes.error ?? 'Could not load challenges.'} />
      </main>
    )
  }

  return (
    <ChallengesWorkspace
      profile={profile}
      initialChallenges={challengesRes.data}
      goals={goalsRes.data?.items ?? []}
    />
  )
}
