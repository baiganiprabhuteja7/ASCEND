'use client'

import { useEffect, useId, type ReactNode } from 'react'
import { Button } from './Button'
import { Icon } from './Icon'
import styles from './Modal.module.css'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  compact?: boolean
  children: ReactNode
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  compact = false,
  children,
}: ModalProps) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className={styles.backdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`${styles.dialog} ${compact ? styles.compact : ''}`}
      >
        <div className={styles.header}>
          <div>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </div>
          <Button
            variant="ghost"
            className={styles.closeButton}
            aria-label={`Close ${title}`}
            onClick={onClose}
          >
            <Icon name="x" size={16} />
          </Button>
        </div>
        {children}
      </div>
    </div>
  )
}
