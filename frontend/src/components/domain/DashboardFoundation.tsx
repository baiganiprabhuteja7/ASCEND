'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { SystemHealthCard } from '@/components/domain/SystemHealthCard'
import { AppShell, type NavItem } from '@/components/layout/AppShell'
import { useTheme } from '@/components/layout/ThemeProvider'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { authFetch } from '@/lib/api/client'
import type { ProfileRead } from '@/types/api'
import styles from './DashboardFoundation.module.css'

const WORKSPACE_NAV: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: 'home' },
]

interface DashboardFoundationProps {
  profile: ProfileRead
}

export function DashboardFoundation({ profile }: DashboardFoundationProps) {
  const router = useRouter()
  const { setTheme } = useTheme()

  useEffect(() => {
    setTheme(profile.theme)
  }, [profile.theme, setTheme])

  async function handleLogout() {
    await authFetch('/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  return (
    <AppShell
      title="Overview"
      activePath="/dashboard"
      navItems={WORKSPACE_NAV}
      isAuthenticated
      userName={profile.full_name}
      userEmail={profile.email}
      onLogout={() => void handleLogout()}
    >
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Private Growth Workspace</span>
            <h1 className={styles.title}>Welcome, {profile.full_name}</h1>
            <p className={styles.subtitle}>
              Your authenticated profile and workspace preferences are persisted in PostgreSQL with
              row-level security.
            </p>
          </div>
          <Badge tone="success">Phase 6 Foundation Ready</Badge>
        </header>

        <div className={styles.grid}>
          <Card>
            <h2 className={styles.sectionTitle}>Saved Workspace Preferences</h2>
            <dl className={styles.kvList}>
              <div className={styles.kvItem}>
                <dt>Time zone</dt>
                <dd>{profile.timezone}</dd>
              </div>
              <div className={styles.kvItem}>
                <dt>Weekly availability</dt>
                <dd>{profile.default_weekly_hours} hours / week</dd>
              </div>
              <div className={styles.kvItem}>
                <dt>Learning style</dt>
                <dd>{profile.preferred_learning_style.replace('_', ' ')}</dd>
              </div>
              <div className={styles.kvItem}>
                <dt>Theme</dt>
                <dd>{profile.theme}</dd>
              </div>
            </dl>

            {profile.learning_interests.length > 0 ? (
              <div className={styles.interests} aria-label="Learning interests">
                {profile.learning_interests.map((interest) => (
                  <Badge key={interest} tone="accent">
                    {interest}
                  </Badge>
                ))}
              </div>
            ) : null}

            {profile.growth_objectives ? (
              <p className={styles.objectives}>{profile.growth_objectives}</p>
            ) : null}
          </Card>

          <SystemHealthCard />
        </div>
      </div>
    </AppShell>
  )
}
