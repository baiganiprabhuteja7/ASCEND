import { redirect } from 'next/navigation'
import { SettingsWorkspace } from '@/components/domain/SettingsWorkspace'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { fetchServerProfile } from '@/lib/api/serverProfile'

export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const { authenticated, profile, error: profileError } = await fetchServerProfile()
  if (!authenticated) redirect('/login?next=%2Fsettings')
  if (profileError || !profile) {
    return (
      <main style={{ maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <ErrorBanner message={profileError ?? 'Could not load profile.'} />
      </main>
    )
  }
  if (!profile.onboarding_completed) redirect('/onboarding')

  return <SettingsWorkspace initialProfile={profile} />
}
