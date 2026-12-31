import { NextRequest, NextResponse } from 'next/server'

export function noStoreJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, private',
    },
  })
}

export function verifySameOriginRequest(request: NextRequest): NextResponse | null {
  const origin = request.headers.get('origin')
  if (origin === null) {
    return null
  }

  let originUrl: URL
  try {
    originUrl = new URL(origin)
  } catch {
    return noStoreJson(
      { error: { code: 'CSRF_ORIGIN_MISMATCH', message: 'Untrusted request origin.' } },
      403,
    )
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const host = forwardedHost || request.headers.get('host')?.trim()
  const proto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    request.nextUrl.protocol.replace(':', '')

  const allowedOrigins = new Set<string>([request.nextUrl.origin])
  if (host) {
    allowedOrigins.add(`${proto}://${host}`)
  }

  if (!allowedOrigins.has(originUrl.origin)) {
    return noStoreJson(
      { error: { code: 'CSRF_ORIGIN_MISMATCH', message: 'Untrusted request origin.' } },
      403,
    )
  }
  return null
}

export function clearSupabaseAuthCookies(request: NextRequest, response: NextResponse): void {
  const isProd = process.env.NODE_ENV === 'production'
  for (const cookie of request.cookies.getAll()) {
    if (cookie.name.startsWith('sb-')) {
      response.cookies.set(cookie.name, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: isProd,
        path: '/',
        maxAge: 0,
      })
    }
  }
}

export interface SupabaseAuthErrorLike {
  status?: number
  code?: string
  message?: string
}

export type AuthEmailFlow = 'recovery' | 'resend' | 'signup'

function isRateLimitError(error: SupabaseAuthErrorLike): boolean {
  const code = (error.code ?? '').toLowerCase()
  const message = (error.message ?? '').toLowerCase()
  return (
    error.status === 429 ||
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    message.includes('rate limit')
  )
}

function isServiceUnavailableError(error: SupabaseAuthErrorLike): boolean {
  const code = (error.code ?? '').toLowerCase()
  const message = (error.message ?? '').toLowerCase()
  return (
    (typeof error.status === 'number' && error.status >= 500) ||
    code.includes('smtp') ||
    code.includes('timeout') ||
    code === 'unexpected_failure' ||
    message.includes('error sending') ||
    message.includes('smtp') ||
    message.includes('service unavailable') ||
    message.includes('fetch failed') ||
    message.includes('network')
  )
}

function isInvalidEmailError(error: SupabaseAuthErrorLike): boolean {
  const code = (error.code ?? '').toLowerCase()
  const message = (error.message ?? '').toLowerCase()
  return (
    code === 'email_address_invalid' ||
    (message.includes('email') && message.includes('invalid'))
  )
}

export function isAlreadyRegisteredError(error: SupabaseAuthErrorLike): boolean {
  const code = (error.code ?? '').toLowerCase()
  const message = (error.message ?? '').toLowerCase()
  return (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already registered') ||
    message.includes('already exists')
  )
}

/**
 * Maps Supabase auth email/signup errors to safe, non-enumerating HTTP responses
 * without leaking raw upstream error details or falsely reporting success.
 */
export function mapSupabaseAuthEmailError(
  error: SupabaseAuthErrorLike,
  flow: AuthEmailFlow,
): NextResponse {
  if (isRateLimitError(error)) {
    return noStoreJson(
      {
        error: {
          code: 'EMAIL_RATE_LIMITED',
          message: 'Too many email requests right now. Please wait a few minutes and try again.',
        },
      },
      429,
    )
  }

  if (isInvalidEmailError(error)) {
    return noStoreJson(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Enter a valid email address.',
        },
      },
      422,
    )
  }

  if (isServiceUnavailableError(error)) {
    return noStoreJson(
      {
        error: {
          code: 'AUTH_SERVICE_UNAVAILABLE',
          message: 'Email delivery is temporarily unavailable. Please try again in a few minutes.',
        },
      },
      503,
    )
  }

  if (flow === 'signup') {
    return noStoreJson(
      {
        error: {
          code: 'SIGNUP_FAILED',
          message: 'Could not complete registration. Please review your details and retry.',
        },
      },
      400,
    )
  }

  return noStoreJson(
    {
      error: {
        code: 'AUTH_SERVICE_UNAVAILABLE',
        message: 'Unable to process this email request right now. Please try again shortly.',
      },
    },
    503,
  )
}
