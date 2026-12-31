import { redirect } from 'next/navigation'
import { OnboardingWizard } from '@/components/domain/OnboardingWizard'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerProfile } from '@/lib/api/serverProfile'

export const dynamic = 'force-dynamic'

export default async function OnboardingPage() {
  const { authenticated, profile, error } = await fetchServerProfile()

  if (!authenticated) {
    redirect('/login?next=/onboarding')
  }

  if (profile?.onboarding_completed) {
    redirect('/dashboard')
  }

  if (error || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner
          message={
            error ?? 'Could not load your onboarding profile. Ensure the backend API is running.'
          }
        />
      </main>
    )
  }

  return <OnboardingWizard initialProfile={profile} />
}
