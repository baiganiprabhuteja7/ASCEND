'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useState, type FormEvent } from 'react'
import { AuthShell } from '@/components/layout/AuthShell'
import authStyles from '@/components/layout/AuthShell.module.css'
import { Button } from '@/components/ui/Button'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Input'
import { LoadingState } from '@/components/ui/LoadingState'
import { authFetch } from '@/lib/api/client'
import { isValidEmail, normalizeEmail } from '@/lib/auth/validation'

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const initialEmail = searchParams.get('email') ?? ''

  const [email, setEmail] = useState(initialEmail)
  const [statusMessage, setStatusMessage] = useState('')
  const [error, setError] = useState('')
  const [isSending, setIsSending] = useState(false)

  async function handleResend(event: FormEvent) {
    event.preventDefault()
    setError('')
    setStatusMessage('')

    const normalized = normalizeEmail(email)
    if (!isValidEmail(normalized)) {
      setError('Enter the email address you registered with.')
      return
    }

    setIsSending(true)
    try {
      const response = await authFetch<{ ok: boolean; message: string }>('/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: normalized }),
      })
      setStatusMessage(response.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend verification email.')
    } finally {
      setIsSending(false)
    }
  }

  return (
    <form className={authStyles.form} onSubmit={handleResend} noValidate>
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

      <Button type="submit" variant="secondary" size="large" fullWidth loading={isSending}>
        {isSending ? 'Sending link…' : 'Resend verification email'}
      </Button>
    </form>
  )
}

export default function VerifyEmailPage() {
  return (
    <AuthShell
      eyebrow="Email Verification"
      introTitle="Confirm your email to enter your workspace."
      introBody="We verify account email addresses before issuing a private session so recovery and privacy controls remain reliable."
      cardTitle="Check your inbox"
      cardSubtitle="Open the confirmation link from your inbox, or request a new link below."
    >
      <Suspense fallback={<LoadingState label="Loading verification options…" rows={2} />}>
        <VerifyEmailContent />
      </Suspense>

      <p className={authStyles.switchRow}>
        Already verified?{' '}
        <Link href="/login" className={authStyles.textLink}>
          Sign in
        </Link>
      </p>
    </AuthShell>
  )
}
