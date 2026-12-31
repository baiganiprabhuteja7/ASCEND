'use client'

import { useId, useState, type InputHTMLAttributes } from 'react'
import { Icon } from './Icon'
import inputStyles from './Input.module.css'
import styles from './PasswordInput.module.css'

export interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string
  helperText?: string
  error?: string
}

export function PasswordInput({
  label,
  helperText,
  error,
  id,
  className = '',
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  const generatedId = useId()
  const inputId = id ?? generatedId
  const messageId = error || helperText ? `${inputId}-msg` : undefined

  return (
    <div className={inputStyles.field}>
      <label htmlFor={inputId} className={inputStyles.label}>
        {label}
      </label>
      <div className={styles.wrapper}>
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={[
            inputStyles.input,
            styles.inputWithToggle,
            error ? inputStyles.inputError : '',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={messageId}
          {...props}
        />
        <button
          type="button"
          className={styles.toggle}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible((prev) => !prev)}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={16} />
        </button>
      </div>
      {error ? (
        <span id={messageId} className={inputStyles.error} role="alert">
          {error}
        </span>
      ) : helperText ? (
        <span id={messageId} className={inputStyles.helper}>
          {helperText}
        </span>
      ) : null}
    </div>
  )
}
