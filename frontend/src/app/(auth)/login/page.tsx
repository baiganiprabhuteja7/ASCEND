'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useState, type FormEvent } from 'react'
import { AuthShell } from '@/components/layout/AuthShell'
import authStyles from '@/components/layout/AuthShell.module.css'
import { Button } from '@/components/ui/Button'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Input } from '@/components/ui/Input'
import { LoadingState } from '@/components/ui/LoadingState'
import { PasswordInput } from '@/components/ui/PasswordInput'
import { authFetch } from '@/lib/api/client'
import { isValidEmail, normalizeEmail } from '@/lib/auth/validation'

interface LoginResponse {
  ok: boolean
  redirectTo: string
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const callbackError = searchParams.get('error')
  const nextPath = searchParams.get('next')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(
    callbackError === 'verification_failed'
      ? 'Verification link is invalid or expired. Request a new one or sign in.'
      : '',
  )
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')

    const normalized = normalizeEmail(email)
    if (!isValidEmail(normalized) || !password) {
      setError('Enter your email address and password.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await authFetch<LoginResponse>('/login', {
        method: 'POST',
        body: JSON.stringify({
          email: normalized,
          password,
          next: nextPath,
        }),
      })
      router.push(result.redirectTo || '/dashboard')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className={authStyles.form} onSubmit={handleSubmit} noValidate>
      {error ? <ErrorBanner message={error} /> : null}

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

      <PasswordInput
        label="Password"
        name="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
      />

      <div className={authStyles.formActions}>
        <Link href="/forgot-password" className={authStyles.textLink}>
          Forgot password?
        </Link>
        <Link href="/verify-email" className={authStyles.textLink}>
          Need verification email?
        </Link>
      </div>

      <Button type="submit" size="large" fullWidth loading={isSubmitting}>
        {isSubmitting ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  )
}

export default function LoginPage() {
  return (
    <AuthShell
      eyebrow="Welcome Back"
      introTitle="Pick up right where you left off."
      introBody="Review today's scheduled actions, keep your weekly budget balanced, and continue steady progress toward your goals."
      cardTitle="Sign in to Ascend"
      cardSubtitle="Enter your account credentials."
    >
      <Suspense fallback={<LoadingState label="Preparing sign-in form…" rows={2} />}>
        <LoginForm />
      </Suspense>

      <p className={authStyles.switchRow}>
        New to Ascend?{' '}
        <Link href="/signup" className={authStyles.textLink}>
          Create an account
        </Link>
      </p>
    </AuthShell>
  )
}
