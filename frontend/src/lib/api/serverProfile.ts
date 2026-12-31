import { getServerEnv } from '@/lib/env'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ProfileRead } from '@/types/api'

export async function fetchServerProfile(): Promise<{
  profile: ProfileRead | null
  error: string | null
  authenticated: boolean
}> {
  if (typeof window !== 'undefined') {
    throw new Error('fetchServerProfile must only run on the server.')
  }

  const supabase = await createSupabaseServerClient()
  if (!supabase) {
    return {
      profile: null,
      error: 'Supabase authentication is not configured yet.',
      authenticated: false,
    }
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return { profile: null, error: null, authenticated: false }
  }

  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (!session?.access_token) {
    return { profile: null, error: null, authenticated: false }
  }

  const { backendApiUrl, bffSharedSecret } = getServerEnv()
  const headers = new Headers({
    Accept: 'application/json',
    Authorization: `Bearer ${session.access_token}`,
  })
  if (bffSharedSecret) {
    headers.set('X-BFF-Secret', bffSharedSecret)
  }

  try {
    const response = await fetch(`${backendApiUrl}/api/v1/profile`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    })
    if (!response.ok) {
      return {
        profile: null,
        error: 'Could not load your profile from the backend service.',
        authenticated: true,
      }
    }
    const profile = (await response.json()) as ProfileRead
    return { profile, error: null, authenticated: true }
  } catch {
    return {
      profile: null,
      error: 'Could not connect to the backend service.',
      authenticated: true,
    }
  }
}
