import styles from './ProgressBar.module.css'

interface ProgressBarProps {
  value: number
  label?: string
  summaryText?: string
  tone?: 'accent' | 'success' | 'warning' | 'danger'
}

export function ProgressBar({
  value,
  label,
  summaryText,
  tone = 'accent',
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))

  return (
    <div className={styles.wrapper}>
      {label || summaryText ? (
        <div className={styles.row}>
          <span>{label}</span>
          <span className={styles.value}>{summaryText ?? `${clamped}%`}</span>
        </div>
      ) : null}
      <div
        className={styles.track}
        role="progressbar"
        aria-label={label ?? 'Progress'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div className={`${styles.fill} ${styles[tone]}`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  )
}
