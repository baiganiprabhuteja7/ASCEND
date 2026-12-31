import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { getPublicEnv } from '@/lib/env'

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/goals',
  '/tasks',
  '/planner',
  '/progress',
  '/challenges',
  '/portfolio',
  '/journal',
  '/settings',
  '/onboarding',
]

const AUTH_GUEST_ONLY_PATHS = ['/login', '/signup']

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request })
  const { supabaseUrl, supabaseAnonKey, isSupabaseConfigured } = getPublicEnv()
  const { pathname, search } = request.nextUrl
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  const isGuestOnly = AUTH_GUEST_ONLY_PATHS.some((path) => pathname === path)

  if (!isSupabaseConfigured) {
    if (isProtected) {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('next', `${pathname}${search}`)
      return NextResponse.redirect(loginUrl)
    }
    return response
  }

  let currentResponse = response
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value)
        })
        currentResponse = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => {
          currentResponse.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
          })
        })
      },
    },
  })

  let user = null
  try {
    const { data, error } = await supabase.auth.getUser()
    if (!error) {
      user = data.user
    }
  } catch {
    user = null
  }

  if (isProtected && !user) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('next', `${pathname}${search}`)
    const redirectResponse = NextResponse.redirect(loginUrl)
    redirectResponse.headers.set('Cache-Control', 'no-store, private')
    return redirectResponse
  }

  if (isGuestOnly && user) {
    const redirectResponse = NextResponse.redirect(new URL('/dashboard', request.url))
    redirectResponse.headers.set('Cache-Control', 'no-store, private')
    return redirectResponse
  }

  if (isProtected || pathname.startsWith('/reset-password')) {
    currentResponse.headers.set('Cache-Control', 'no-store, private')
  }

  return currentResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
