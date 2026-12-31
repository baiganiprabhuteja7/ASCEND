'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { AuthShell } from '@/components/layout/AuthShell'
import authStyles from '@/components/layout/AuthShell.module.css'
import { Button } from '@/components/ui/Button'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { PasswordInput } from '@/components/ui/PasswordInput'
import { authFetch } from '@/lib/api/client'
import { validatePasswordStrength } from '@/lib/auth/validation'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')

    const strengthError = validatePasswordStrength(password)
    if (strengthError) {
      setError(strengthError)
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await authFetch<{ ok: boolean; redirectTo: string }>('/reset-password', {
        method: 'POST',
        body: JSON.stringify({ password, confirmPassword }),
      })
      router.push(result.redirectTo || '/dashboard')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset your password.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthShell
      eyebrow="Set New Password"
      introTitle="Choose a fresh password for your workspace."
      introBody="Use at least 12 characters with uppercase, lowercase, a number, and an ASCII symbol."
      cardTitle="Reset password"
      cardSubtitle="Your new password takes effect immediately."
    >
      <form className={authStyles.form} onSubmit={handleSubmit} noValidate>
        {error ? <ErrorBanner message={error} /> : null}

        <PasswordInput
          label="New password"
          name="password"
          autoComplete="new-password"
          helperText="12–128 characters with uppercase, lowercase, number, and ASCII symbol."
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        <PasswordInput
          label="Confirm new password"
          name="confirmPassword"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          required
        />

        <Button type="submit" size="large" fullWidth loading={isSubmitting}>
          {isSubmitting ? 'Updating password…' : 'Update password'}
        </Button>
      </form>

      <p className={authStyles.switchRow}>
        Need a new recovery link?{' '}
        <Link href="/forgot-password" className={authStyles.textLink}>
          Request reset link
        </Link>
      </p>
    </AuthShell>
  )
}
