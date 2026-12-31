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
  if (origin !== null && origin !== request.nextUrl.origin) {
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
