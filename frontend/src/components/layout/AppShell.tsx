'use client'

import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon, type IconName } from '@/components/ui/Icon'
import { Brand } from './Brand'
import { ThemeToggle } from './ThemeToggle'
import styles from './AppShell.module.css'

export interface NavItem {
  href: string
  label: string
  icon: IconName
}

interface AppShellProps {
  title: string
  activePath: string
  navItems: NavItem[]
  isAuthenticated?: boolean
  userName?: string
  userEmail?: string
  onLogout?: () => void
  children: ReactNode
}

export function AppShell({
  title,
  activePath,
  navItems,
  isAuthenticated = false,
  userName,
  userEmail,
  onLogout,
  children,
}: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  return (
    <div className={styles.layout}>
      {menuOpen ? (
        <button
          type="button"
          className={styles.backdrop}
          aria-label="Close navigation menu"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}

      <aside className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ''}`}>
        <Brand isAuthenticated={isAuthenticated} />
        <nav className={styles.navSection} aria-label="Workspace navigation">
          <span className={styles.navLabel}>Workspace</span>
          {navItems.map((item) => {
            const isActive = activePath === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                <Icon name={item.icon} size={16} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>
        <div className={styles.sidebarFooter}>
          {userName ? (
            <div className={styles.userBox}>
              <span className={styles.userName}>{userName}</span>
              {userEmail ? <span className={styles.userEmail}>{userEmail}</span> : null}
            </div>
          ) : null}
          <ThemeToggle />
          {onLogout ? (
            <Button variant="ghost" fullWidth onClick={onLogout}>
              <Icon name="logOut" size={15} />
              Sign out
            </Button>
          ) : null}
        </div>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.menuButton}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <Icon name={menuOpen ? 'x' : 'menu'} size={18} />
            </button>
            <span className={styles.pageTitle}>{title}</span>
          </div>
          <ThemeToggle />
        </header>
        <main className={styles.content}>{children}</main>
      </div>
    </div>
  )
}
