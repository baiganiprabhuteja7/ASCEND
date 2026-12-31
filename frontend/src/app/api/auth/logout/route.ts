import { NextRequest } from 'next/server'
import { clearSupabaseAuthCookies, noStoreJson, verifySameOriginRequest } from '@/lib/auth/http'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  const csrfError = verifySameOriginRequest(request)
  if (csrfError) return csrfError

  const supabase = await createSupabaseServerClient()
  if (supabase) {
    try {
      await supabase.auth.signOut()
    } catch {
      // Proceed to clear local cookies even if upstream revocation fails.
    }
  }

  const response = noStoreJson({ ok: true, redirectTo: '/login' })
  clearSupabaseAuthCookies(request, response)
  return response
}
