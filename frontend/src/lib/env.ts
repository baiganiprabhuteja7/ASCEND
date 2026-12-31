export interface PublicEnv {
  supabaseUrl: string
  supabaseAnonKey: string
  isSupabaseConfigured: boolean
}

export interface ServerEnv extends PublicEnv {
  backendApiUrl: string
  bffSharedSecret: string
}

function validateHttpUrl(rawValue: string, name: string): string {
  const trimmed = rawValue.trim()
  if (!trimmed) return ''
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`Environment variable ${name} must be a valid URL.`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Environment variable ${name} must use http or https.`)
  }
  return parsed.origin + parsed.pathname.replace(/\/$/, '')
}

export function getPublicEnv(): PublicEnv {
  const supabaseUrl = validateHttpUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    'NEXT_PUBLIC_SUPABASE_URL',
  )
  const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim()
  return {
    supabaseUrl,
    supabaseAnonKey,
    isSupabaseConfigured: Boolean(supabaseUrl && supabaseAnonKey),
  }
}

export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() must only be called on the server.')
  }
  const publicEnv = getPublicEnv()
  const rawBackendUrl = process.env.BACKEND_API_URL ?? 'http://127.0.0.1:8000'
  const backendApiUrl = validateHttpUrl(rawBackendUrl, 'BACKEND_API_URL')
  if (!backendApiUrl) {
    throw new Error('BACKEND_API_URL must be configured.')
  }
  const bffSharedSecret = (process.env.BFF_SHARED_SECRET ?? '').trim()
  return {
    ...publicEnv,
    backendApiUrl,
    bffSharedSecret,
  }
}
