import Link from 'next/link'
import { Brand } from '@/components/layout/Brand'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { SystemHealthCard } from '@/components/domain/SystemHealthCard'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import styles from './page.module.css'

const pillars = [
  {
    icon: 'target' as const,
    title: 'Capacity-Anchored Goals',
    description:
      'Define goals with realistic weekly hours, skill levels, deadlines, and learning constraints.',
  },
  {
    icon: 'calendar' as const,
    title: 'Deterministic Roadmaps',
    description:
      'Rule-based Python planning schedules milestones and tasks around your existing commitments.',
  },
  {
    icon: 'barChart' as const,
    title: 'Honest Progress & Impact',
    description:
      'Every metric is derived directly from persisted database records, reflections, and contributions.',
  },
]

export default async function LandingPage() {
  const supabase = await createSupabaseServerClient()
  const authResult = supabase ? await supabase.auth.getUser() : null
  const isAuthenticated = Boolean(authResult?.data.user)

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Brand isAuthenticated={isAuthenticated} />
        <div className={styles.headerActions}>
          <ThemeToggle />
          {isAuthenticated ? (
            <Link href="/dashboard" className={styles.primaryCta}>
              Open workspace
              <Icon name="arrowRight" size={15} />
            </Link>
          ) : (
            <>
              <Link href="/login" className={styles.secondaryCta}>
                Sign in
              </Link>
              <Link href="/signup" className={styles.primaryCta}>
                Get started
                <Icon name="arrowRight" size={15} />
              </Link>
            </>
          )}
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <span className={styles.kicker}>Deterministic Personal Growth Platform</span>
            <h1 className={styles.heading}>Turn goals into structured, measurable growth.</h1>
            <p className={styles.subtitle}>
              Ascend 2.0 pairs a calm, dual-theme workspace with a deterministic Python planning
              engine and strict row-level privacy.
            </p>
            <div className={styles.heroActions}>
              <Link
                href={isAuthenticated ? '/dashboard' : '/signup'}
                className={styles.primaryCtaLarge}
              >
                {isAuthenticated ? 'Continue to dashboard' : 'Create your workspace'}
                <Icon name="arrowRight" size={16} />
              </Link>
              {!isAuthenticated ? (
                <Link href="/login" className={styles.secondaryCtaLarge}>
                  Sign in to existing account
                </Link>
              ) : null}
              <Badge tone="accent">100% Deterministic · Non-AI</Badge>
            </div>
          </div>

          <SystemHealthCard />
        </section>

        <section className={styles.pillars} aria-label="Core platform pillars">
          {pillars.map((pillar) => (
            <Card key={pillar.title} className={styles.pillarCard}>
              <div className={styles.pillarIcon}>
                <Icon name={pillar.icon} size={18} />
              </div>
              <h2 className={styles.pillarTitle}>{pillar.title}</h2>
              <p className={styles.pillarCopy}>{pillar.description}</p>
            </Card>
          ))}
        </section>
      </main>

      <footer className={styles.footer}>
        <span>ASCEND 2.0</span>
        <span>Turn Goals Into Growth · Conventional Full-Stack Architecture</span>
      </footer>
    </div>
  )
}
