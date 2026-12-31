import {
  useId,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import inputStyles from './Input.module.css'

interface BaseFieldProps {
  label: string
  helperText?: string
  error?: string
}

export interface SelectFieldProps
  extends BaseFieldProps,
    SelectHTMLAttributes<HTMLSelectElement> {
  children: ReactNode
}

export function SelectField({
  label,
  helperText,
  error,
  id,
  className = '',
  children,
  ...props
}: SelectFieldProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const msgId = error || helperText ? `${fieldId}-msg` : undefined

  return (
    <div className={inputStyles.field}>
      <label htmlFor={fieldId} className={inputStyles.label}>
        {label}
      </label>
      <select
        id={fieldId}
        className={[inputStyles.input, error ? inputStyles.inputError : '', className]
          .filter(Boolean)
          .join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={msgId}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <span id={msgId} className={inputStyles.error} role="alert">
          {error}
        </span>
      ) : helperText ? (
        <span id={msgId} className={inputStyles.helper}>
          {helperText}
        </span>
      ) : null}
    </div>
  )
}

export interface TextareaFieldProps
  extends BaseFieldProps,
    TextareaHTMLAttributes<HTMLTextAreaElement> {}

export function TextareaField({
  label,
  helperText,
  error,
  id,
  className = '',
  rows = 3,
  ...props
}: TextareaFieldProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const msgId = error || helperText ? `${fieldId}-msg` : undefined

  return (
    <div className={inputStyles.field}>
      <label htmlFor={fieldId} className={inputStyles.label}>
        {label}
      </label>
      <textarea
        id={fieldId}
        rows={rows}
        style={{ height: 'auto', padding: 'var(--space-3)', resize: 'vertical' }}
        className={[inputStyles.input, error ? inputStyles.inputError : '', className]
          .filter(Boolean)
          .join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={msgId}
        {...props}
      />
      {error ? (
        <span id={msgId} className={inputStyles.error} role="alert">
          {error}
        </span>
      ) : helperText ? (
        <span id={msgId} className={inputStyles.helper}>
          {helperText}
        </span>
      ) : null}
    </div>
  )
}
