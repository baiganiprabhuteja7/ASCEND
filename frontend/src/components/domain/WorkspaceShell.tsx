'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, type ReactNode } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { useTheme } from '@/components/layout/ThemeProvider'
import { authFetch } from '@/lib/api/client'
import { WORKSPACE_NAV } from '@/lib/workspace'
import type { ProfileRead } from '@/types/api'

interface WorkspaceShellProps {
  title: string
  activePath: string
  profile: ProfileRead
  children: ReactNode
}

export function WorkspaceShell({
  title,
  activePath,
  profile,
  children,
}: WorkspaceShellProps) {
  const router = useRouter()
  const { setTheme } = useTheme()
  const appliedInitialTheme = useRef(false)

  useEffect(() => {
    if (!appliedInitialTheme.current) {
      appliedInitialTheme.current = true
      if (!globalThis.localStorage?.getItem('ascend-theme')) {
        setTheme(profile.theme)
      }
    }
  }, [profile.theme, setTheme])

  async function handleLogout() {
    await authFetch('/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  return (
    <AppShell
      title={title}
      activePath={activePath}
      navItems={WORKSPACE_NAV}
      isAuthenticated
      userName={profile.full_name}
      userEmail={profile.email}
      onLogout={() => void handleLogout()}
    >
      {children}
    </AppShell>
  )
}
