import { NextRequest } from 'next/server'
import { fetchServerProfile } from '@/lib/api/serverProfile'
import { noStoreJson, verifySameOriginRequest } from '@/lib/auth/http'
import { isValidEmail, normalizeEmail, sanitizeRedirectPath } from '@/lib/auth/validation'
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

  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const requestedNext = typeof body.next === 'string' ? body.next : null

  if (!isValidEmail(email) || !password) {
    return noStoreJson(
      { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } },
      401,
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

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    if (error.message.toLowerCase().includes('email not confirmed')) {
      return noStoreJson(
        {
          error: {
            code: 'EMAIL_NOT_VERIFIED',
            message: 'Please verify your email address before signing in.',
          },
        },
        403,
      )
    }
    return noStoreJson(
      { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } },
      401,
    )
  }

  const { profile } = await fetchServerProfile(data.session?.access_token)
  const defaultTarget = profile?.onboarding_completed ? '/dashboard' : '/onboarding'
  const redirectTo =
    profile && !profile.onboarding_completed
      ? '/onboarding'
      : sanitizeRedirectPath(requestedNext, defaultTarget)

  return noStoreJson({ ok: true, redirectTo })
}
