import { NextRequest } from 'next/server'
import { noStoreJson, verifySameOriginRequest } from '@/lib/auth/http'
import { isValidEmail, normalizeEmail } from '@/lib/auth/validation'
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
  if (!isValidEmail(email)) {
    return noStoreJson(
      { error: { code: 'VALIDATION_ERROR', message: 'Enter a valid email address.' } },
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
  await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo },
  })

  return noStoreJson({
    ok: true,
    message: 'If this email is pending verification, a fresh link has been sent.',
  })
}
