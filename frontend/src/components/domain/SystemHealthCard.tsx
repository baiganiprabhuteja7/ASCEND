'use client'

import { useCallback, useEffect, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Icon } from '@/components/ui/Icon'
import { LoadingState } from '@/components/ui/LoadingState'
import { fetchSystemHealth } from '@/lib/api/client'
import type { HealthResponse } from '@/types/api'
import styles from './SystemHealthCard.module.css'

export function SystemHealthCard() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const applyHealthSuccess = useCallback((result: HealthResponse) => {
    setHealth(result)
    setError('')
    setIsLoading(false)
  }, [])

  const applyHealthError = useCallback((err: unknown) => {
    if (err instanceof Error && err.name === 'AbortError') return
    setHealth(null)
    setError(err instanceof Error ? err.message : 'Could not verify backend health.')
    setIsLoading(false)
  }, [])

  const checkHealth = useCallback(() => {
    setIsLoading(true)
    setError('')
    void fetchSystemHealth().then(applyHealthSuccess, applyHealthError)
  }, [applyHealthSuccess, applyHealthError])

  useEffect(() => {
    const controller = new AbortController()
    void fetchSystemHealth(controller.signal).then(applyHealthSuccess, applyHealthError)
    return () => controller.abort()
  }, [applyHealthSuccess, applyHealthError])

  const dbTone =
    health?.database === 'connected'
      ? 'success'
      : health?.database === 'unconfigured'
        ? 'warning'
        : 'danger'

  return (
    <Card className={styles.card}>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>Phase 5 Foundation · BFF Health Check</span>
          <h2 className={styles.title}>Full-Stack Connectivity</h2>
        </div>
        <Button variant="secondary" onClick={() => void checkHealth()} loading={isLoading}>
          <Icon name="refresh" size={14} />
          Check
        </Button>
      </div>

      {isLoading && !health && !error ? (
        <LoadingState label="Verifying Next.js BFF to FastAPI connection…" rows={2} />
      ) : null}

      {error ? <ErrorBanner message={error} onRetry={() => void checkHealth()} /> : null}

      {health ? (
        <dl className={styles.grid}>
          <div className={styles.item}>
            <dt>API Status</dt>
            <dd>
              <Badge tone={health.status === 'ok' ? 'success' : 'warning'}>
                <Icon name="checkCircle" size={12} />
                {health.status.toUpperCase()}
              </Badge>
            </dd>
          </div>
          <div className={styles.item}>
            <dt>Database</dt>
            <dd>
              <Badge tone={dbTone}>{health.database}</Badge>
            </dd>
          </div>
          <div className={styles.item}>
            <dt>Service</dt>
            <dd className={styles.mono}>{health.service}</dd>
          </div>
          <div className={styles.item}>
            <dt>Version</dt>
            <dd className={styles.mono}>{health.version}</dd>
          </div>
        </dl>
      ) : null}
    </Card>
  )
}
