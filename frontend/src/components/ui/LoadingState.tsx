import styles from './States.module.css'

interface LoadingStateProps {
  label?: string
  rows?: number
}

export function LoadingState({ label = 'Loading…', rows = 3 }: LoadingStateProps) {
  return (
    <div className={styles.stateBox} role="status" aria-live="polite">
      <p className={styles.description}>{label}</p>
      <div className={styles.skeletonStack} aria-hidden="true">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className={styles.skeletonLine}
            style={{ width: `${92 - index * 12}%` }}
          />
        ))}
      </div>
    </div>
  )
}
