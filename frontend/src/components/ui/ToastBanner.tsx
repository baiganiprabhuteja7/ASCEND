'use client'

import { Button } from './Button'
import { Icon } from './Icon'
import styles from './States.module.css'

interface ToastBannerProps {
  message: string
  onDismiss: () => void
}

export function ToastBanner({ message, onDismiss }: ToastBannerProps) {
  return (
    <div className={`${styles.banner} ${styles.bannerSuccess}`} role="status" aria-live="polite">
      <div className={styles.bannerContent}>
        <Icon name="checkCircle" size={16} />
        <span>{message}</span>
      </div>
      <Button variant="ghost" aria-label="Dismiss notification" onClick={onDismiss}>
        <Icon name="x" size={14} />
      </Button>
    </div>
  )
}
