import { redirect } from 'next/navigation'
import { JournalWorkspace } from '@/components/domain/JournalWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerBackend, fetchServerProfile } from '@/lib/api/serverProfile'
import type { GoalRead, JournalEntryRead, PaginatedResponse } from '@/types/api'

export const dynamic = 'force-dynamic'

export default async function JournalPage() {
  const { authenticated, profile, error: profileError } = await fetchServerProfile()
  if (!authenticated) redirect('/login?next=%2Fjournal')
  if (profileError || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={profileError ?? 'Could not load profile.'} />
      </main>
    )
  }
  if (!profile.onboarding_completed) redirect('/onboarding')

  const [journalRes, goalsRes] = await Promise.all([
    fetchServerBackend<PaginatedResponse<JournalEntryRead>>('/journal?limit=30'),
    fetchServerBackend<PaginatedResponse<GoalRead>>('/goals?limit=100'),
  ])

  if (journalRes.error || !journalRes.data) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={journalRes.error ?? 'Could not load journal.'} />
      </main>
    )
  }

  return (
    <JournalWorkspace
      profile={profile}
      initialPage={journalRes.data}
      goals={goalsRes.data?.items ?? []}
    />
  )
}
