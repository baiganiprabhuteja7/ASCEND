'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { AuthShell } from '@/components/layout/AuthShell'
import authStyles from '@/components/layout/AuthShell.module.css'
import { Button } from '@/components/ui/Button'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Input'
import { authFetch } from '@/lib/api/client'
import { isValidEmail, normalizeEmail } from '@/lib/auth/validation'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setStatusMessage('')

    const normalized = normalizeEmail(email)
    if (!isValidEmail(normalized)) {
      setError('Enter a valid email address.')
      return
    }

    setIsSubmitting(true)
    try {
      const response = await authFetch<{ ok: boolean; message: string }>('/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: normalized }),
      })
      setStatusMessage(response.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send recovery email.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthShell
      eyebrow="Account Recovery"
      introTitle="Reset access safely."
      introBody="We will send a time-limited recovery link to your verified email address without exposing account details."
      cardTitle="Forgot password"
      cardSubtitle="Enter the email associated with your Ascend account."
    >
      <form className={authStyles.form} onSubmit={handleSubmit} noValidate>
        {error ? <ErrorBanner message={error} /> : null}
        {statusMessage ? (
          <div className={authStyles.successBox} role="status">
            <Icon name="checkCircle" size={16} />
            <span>{statusMessage}</span>
          </div>
        ) : null}

        <Input
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <Button type="submit" size="large" fullWidth loading={isSubmitting}>
          {isSubmitting ? 'Sending reset link…' : 'Send reset link'}
        </Button>
      </form>

      <p className={authStyles.switchRow}>
        Remembered your password?{' '}
        <Link href="/login" className={authStyles.textLink}>
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  )
}
