import { Button } from './Button'
import { Icon } from './Icon'
import styles from './States.module.css'

interface ErrorBannerProps {
  message: string
  onRetry?: () => void
}

export function ErrorBanner({ message, onRetry }: ErrorBannerProps) {
  return (
    <div className={styles.banner} role="alert">
      <div className={styles.bannerContent}>
        <Icon name="alertCircle" size={16} />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          <Icon name="refresh" size={14} />
          Retry
        </Button>
      ) : null}
    </div>
  )
}
