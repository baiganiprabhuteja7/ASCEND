import type { ReactNode } from 'react'
import { Brand } from './Brand'
import { ThemeToggle } from './ThemeToggle'
import { Icon } from '@/components/ui/Icon'
import styles from './AuthShell.module.css'

interface AuthShellProps {
  eyebrow: string
  introTitle: string
  introBody: string
  cardTitle: string
  cardSubtitle: string
  children: ReactNode
}

export function AuthShell({
  eyebrow,
  introTitle,
  introBody,
  cardTitle,
  cardSubtitle,
  children,
}: AuthShellProps) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Brand isAuthenticated={false} />
        <div className={styles.headerRight}>
          <ThemeToggle />
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.intro}>
          <span className={styles.eyebrow}>{eyebrow}</span>
          <h1 className={styles.introTitle}>{introTitle}</h1>
          <p className={styles.introBody}>{introBody}</p>
          <div className={styles.securityNote}>
            <Icon name="shield" size={14} />
            <span>Private workspace protected with server-side HttpOnly sessions and RLS</span>
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>{cardTitle}</h2>
            <p className={styles.cardSubtitle}>{cardSubtitle}</p>
          </div>
          {children}
        </section>
      </main>

      <footer className={styles.footer}>
        <span>ASCEND 2.0</span>
        <span>Turn Goals Into Growth.</span>
      </footer>
    </div>
  )
}
