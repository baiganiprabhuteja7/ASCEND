import { noStoreJson } from '@/lib/auth/http'
import { createSupabaseServerClient, getSafeSupabaseUser } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createSupabaseServerClient()
  if (!supabase) {
    return noStoreJson({ authenticated: false, user: null })
  }

  const user = await getSafeSupabaseUser(supabase)
  if (!user) {
    return noStoreJson({ authenticated: false, user: null })
  }

  const fullName =
    typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : null

  return noStoreJson({
    authenticated: true,
    user: {
      id: user.id,
      email: user.email ?? null,
      fullName,
    },
  })
}
