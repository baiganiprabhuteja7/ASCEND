import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import styles from './States.module.css'

interface EmptyStateProps {
  icon?: IconName
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ icon = 'target', title, description, action }: EmptyStateProps) {
  return (
    <section className={styles.stateBox}>
      <div className={styles.iconWrap}>
        <Icon name={icon} size={20} />
      </div>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.description}>{description}</p>
      {action}
    </section>
  )
}
