import { getServerEnv } from '@/lib/env'
import { createSupabaseServerClient, getSafeSupabaseUser } from '@/lib/supabase/server'
import type { ProfileRead } from '@/types/api'

export async function fetchServerBackend<T>(
  apiPath: string,
  accessTokenOverride?: string,
): Promise<{
  data: T | null
  status: number | null
  error: string | null
  authenticated: boolean
}> {
  if (typeof window !== 'undefined') {
    throw new Error('fetchServerBackend must only run on the server.')
  }

  let accessToken = accessTokenOverride ?? null
  if (!accessToken) {
    const supabase = await createSupabaseServerClient()
    if (!supabase) {
      return {
        data: null,
        status: null,
        error: 'Supabase authentication is not configured yet.',
        authenticated: false,
      }
    }

    const user = await getSafeSupabaseUser(supabase)
    if (!user) {
      return { data: null, status: null, error: null, authenticated: false }
    }

    const {
      data: { session },
    } = await supabase.auth.getSession()

    accessToken = session?.access_token ?? null
  }

  if (!accessToken) {
    return { data: null, status: null, error: null, authenticated: false }
  }

  const { backendApiUrl, bffSharedSecret } = getServerEnv()
  const headers = new Headers({
    Accept: 'application/json',
    Authorization: `Bearer ${accessToken}`,
  })
  if (bffSharedSecret) {
    headers.set('X-BFF-Secret', bffSharedSecret)
  }

  try {
    const response = await fetch(`${backendApiUrl}/api/v1${apiPath}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    })
    if (!response.ok) {
      return {
        data: null,
        status: response.status,
        error: response.status === 404 ? 'Resource not found.' : 'Could not load workspace data from the backend service.',
        authenticated: true,
      }
    }
    const payload = (await response.json()) as T
    return { data: payload, status: response.status, error: null, authenticated: true }
  } catch {
    return {
      data: null,
      status: null,
      error: 'Could not connect to the backend service.',
      authenticated: true,
    }
  }
}

export async function fetchServerProfile(accessTokenOverride?: string): Promise<{
  profile: ProfileRead | null
  error: string | null
  authenticated: boolean
}> {
  const res = await fetchServerBackend<ProfileRead>('/profile', accessTokenOverride)
  return {
    profile: res.data,
    error: res.error,
    authenticated: res.authenticated,
  }
}
