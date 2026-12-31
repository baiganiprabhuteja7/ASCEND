import { NextRequest, NextResponse } from 'next/server'
import { getServerEnv } from '@/lib/env'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function noStoreJson(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, private',
    },
  })
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const { path } = await context.params
  if (!path.length || path.some((segment) => segment === '..' || segment.includes('\\'))) {
    return noStoreJson(
      { error: { code: 'INVALID_PATH', message: 'Invalid API path' } },
      400,
    )
  }

  if (MUTATING_METHODS.has(request.method)) {
    const origin = request.headers.get('origin')
    if (origin !== null && origin !== request.nextUrl.origin) {
      return noStoreJson(
        { error: { code: 'CSRF_ORIGIN_MISMATCH', message: 'Untrusted request origin' } },
        403,
      )
    }
  }

  const joinedPath = path.join('/')
  const isPublicHealth = request.method === 'GET' && joinedPath === 'health'

  let accessToken: string | null = null
  if (!isPublicHealth) {
    const supabase = await createSupabaseServerClient()
    if (!supabase) {
      return noStoreJson(
        {
          error: {
            code: 'AUTH_NOT_CONFIGURED',
            message: 'Authentication is not configured yet.',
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
        { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
        401,
      )
    }
    const {
      data: { session },
    } = await supabase.auth.getSession()
    accessToken = session?.access_token ?? null
    if (!accessToken) {
      return noStoreJson(
        { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
        401,
      )
    }
  }

  const { backendApiUrl, bffSharedSecret } = getServerEnv()
  const targetUrl = new URL(`${backendApiUrl}/api/v1/${joinedPath}`)
  targetUrl.search = request.nextUrl.search

  const upstreamHeaders = new Headers({
    Accept: 'application/json',
  })
  const contentType = request.headers.get('content-type')
  if (contentType) {
    upstreamHeaders.set('Content-Type', contentType)
  }
  if (accessToken) {
    upstreamHeaders.set('Authorization', `Bearer ${accessToken}`)
  }
  if (bffSharedSecret) {
    upstreamHeaders.set('X-BFF-Secret', bffSharedSecret)
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 10_000)

  try {
    const body =
      request.method === 'GET' || request.method === 'HEAD'
        ? undefined
        : await request.text()

    const upstreamResponse = await fetch(targetUrl, {
      method: request.method,
      headers: upstreamHeaders,
      body,
      signal: controller.signal,
      cache: 'no-store',
    })

    const responseText = upstreamResponse.status === 204 ? '' : await upstreamResponse.text()
    return new NextResponse(responseText || null, {
      status: upstreamResponse.status,
      headers: {
        'Content-Type': upstreamResponse.headers.get('content-type') ?? 'application/json',
        'Cache-Control': 'no-store, private',
      },
    })
  } catch {
    return noStoreJson(
      {
        error: {
          code: 'UPSTREAM_UNAVAILABLE',
          message: 'Backend service is currently unavailable.',
        },
      },
      502,
    )
  } finally {
    clearTimeout(timeoutId)
  }
}

export const GET = proxyRequest
export const POST = proxyRequest
export const PUT = proxyRequest
export const PATCH = proxyRequest
export const DELETE = proxyRequest
