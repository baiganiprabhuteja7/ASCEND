'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { AuthShell } from '@/components/layout/AuthShell'
import authStyles from '@/components/layout/AuthShell.module.css'
import { Button } from '@/components/ui/Button'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Input } from '@/components/ui/Input'
import { PasswordInput } from '@/components/ui/PasswordInput'
import { authFetch } from '@/lib/api/client'
import { validateSignupPayload } from '@/lib/auth/validation'

interface SignupResponse {
  ok: boolean
  needsVerification: boolean
  redirectTo?: string
  message: string
}

export default function SignupPage() {
  const router = useRouter()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')

    const check = validateSignupPayload({
      fullName,
      email,
      password,
      confirmPassword,
    })
    if (!check.ok) {
      setError(check.message)
      return
    }

    setIsSubmitting(true)
    try {
      const result = await authFetch<SignupResponse>('/signup', {
        method: 'POST',
        body: JSON.stringify({
          fullName: check.fullName,
          email: check.email,
          password: check.password,
          confirmPassword,
        }),
      })

      if (!result.needsVerification && result.redirectTo) {
        router.push(result.redirectTo)
        router.refresh()
        return
      }
      router.push(`/verify-email?email=${encodeURIComponent(check.email)}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your account.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthShell
      eyebrow="Get Started"
      introTitle="Create your private growth workspace."
      introBody="Set goals grounded in your real weekly hours, build rule-based roadmaps, and track honest progress at your own pace."
      cardTitle="Create account"
      cardSubtitle="Use a strong password to protect your workspace."
    >
      <form className={authStyles.form} onSubmit={handleSubmit} noValidate>
        {error ? <ErrorBanner message={error} /> : null}

        <Input
          label="Display name"
          name="fullName"
          autoComplete="name"
          placeholder="Alex Rivera"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          required
          minLength={2}
          maxLength={120}
        />

        <Input
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          maxLength={320}
        />

        <PasswordInput
          label="Password"
          name="password"
          autoComplete="new-password"
          helperText="12–128 characters with uppercase, lowercase, number, and ASCII symbol."
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        <PasswordInput
          label="Confirm password"
          name="confirmPassword"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          required
        />

        <Button type="submit" size="large" fullWidth loading={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className={authStyles.switchRow}>
        Already have an account?{' '}
        <Link href="/login" className={authStyles.textLink}>
          Sign in
        </Link>
      </p>
    </AuthShell>
  )
}
