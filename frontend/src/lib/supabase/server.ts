import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getPublicEnv } from '@/lib/env'

function enforceHttpOnlyCookieOptions(options?: CookieOptions): CookieOptions {
  return {
    ...options,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  }
}

export async function getSafeSupabaseUser(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
) {
  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()
    if (error || !user) return null
    return user
  } catch {
    return null
  }
}

/**
 * Server-only Supabase client.
 * Browser clients are intentionally omitted so auth tokens stay in HttpOnly cookies.
 */
export async function createSupabaseServerClient() {
  const { supabaseUrl, supabaseAnonKey, isSupabaseConfigured } = getPublicEnv()
  if (!isSupabaseConfigured) {
    return null
  }

  const cookieStore = await cookies()
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, enforceHttpOnlyCookieOptions(options))
          })
        } catch {
          // Safe no-op when invoked from a Server Component render; middleware persists cookies.
        }
      },
    },
  })
}
