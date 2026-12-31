import { NextRequest } from 'next/server'
import {
  isAlreadyRegisteredError,
  mapSupabaseAuthEmailError,
  noStoreJson,
  verifySameOriginRequest,
} from '@/lib/auth/http'
import { validateSignupPayload } from '@/lib/auth/validation'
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

  const validation = validateSignupPayload({
    fullName: body.fullName,
    email: body.email,
    password: body.password,
    confirmPassword: body.confirmPassword,
  })
  if (!validation.ok) {
    return noStoreJson(
      { error: { code: 'VALIDATION_ERROR', message: validation.message } },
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

  const emailRedirectTo = `${request.nextUrl.origin}/api/auth/callback?next=/onboarding`
  let data: { session: unknown } | null = null
  try {
    const result = await supabase.auth.signUp({
      email: validation.email,
      password: validation.password,
      options: {
        data: { full_name: validation.fullName },
        emailRedirectTo,
      },
    })

    if (result.error) {
      // Avoid leaking whether an email is already registered on ambiguous signup conflicts.
      if (isAlreadyRegisteredError(result.error)) {
        return noStoreJson({
          ok: true,
          needsVerification: true,
          message: 'If this email is eligible, check your inbox for a verification link.',
        })
      }
      return mapSupabaseAuthEmailError(result.error, 'signup')
    }
    data = result.data
  } catch {
    return mapSupabaseAuthEmailError({ status: 503, message: 'network error' }, 'signup')
  }

  const hasActiveSession = Boolean(data?.session)
  return noStoreJson(
    {
      ok: true,
      needsVerification: !hasActiveSession,
      redirectTo: hasActiveSession ? '/onboarding' : '/verify-email',
      message: hasActiveSession
        ? 'Account created.'
        : 'If this email is eligible, check your inbox for a verification link.',
    },
    201,
  )
}
