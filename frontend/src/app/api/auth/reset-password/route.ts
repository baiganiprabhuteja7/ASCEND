import { NextRequest } from 'next/server'
import { noStoreJson, verifySameOriginRequest } from '@/lib/auth/http'
import { validatePasswordStrength } from '@/lib/auth/validation'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  const csrfError = verifySameOriginRequest(request)
  if (csrfError) return csrfError

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return noStoreJson({ error: { code: 'INVALID_JSON', message: 'Invalid request body.' } }, 400)
  }

  const password = typeof body.password === 'string' ? body.password : ''
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : ''

  const strengthError = validatePasswordStrength(password)
  if (strengthError) {
    return noStoreJson({ error: { code: 'VALIDATION_ERROR', message: strengthError } }, 422)
  }
  if (password !== confirmPassword) {
    return noStoreJson(
      { error: { code: 'VALIDATION_ERROR', message: 'Passwords do not match.' } },
      422,
    )
  }

  const supabase = await createSupabaseServerClient()
  if (!supabase) {
    return noStoreJson(
      {
        error: {
          code: 'AUTH_NOT_CONFIGURED',
          message: 'Supabase authentication is not configured in environment variables.',
        },
      },
      503,
    )
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return noStoreJson(
      {
        error: {
          code: 'RECOVERY_SESSION_REQUIRED',
          message: 'Your reset link has expired or is invalid. Request a new password reset.',
        },
      },
      401,
    )
  }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    return noStoreJson(
      {
        error: {
          code: 'PASSWORD_RESET_FAILED',
          message: 'Could not update your password. Request a fresh reset link and try again.',
        },
      },
      400,
    )
  }

  return noStoreJson({ ok: true, redirectTo: '/dashboard' })
}
