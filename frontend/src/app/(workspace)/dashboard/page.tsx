import { redirect } from 'next/navigation'
import { DashboardFoundation } from '@/components/domain/DashboardFoundation'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerProfile } from '@/lib/api/serverProfile'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const { authenticated, profile, error } = await fetchServerProfile()

  if (!authenticated) {
    redirect('/login?next=/dashboard')
  }

  if (error || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner
          message={
            error ?? 'Could not load your workspace profile. Ensure the backend API is running.'
          }
        />
      </main>
    )
  }

  if (!profile.onboarding_completed) {
    redirect('/onboarding')
  }

  return <DashboardFoundation profile={profile} />
}
