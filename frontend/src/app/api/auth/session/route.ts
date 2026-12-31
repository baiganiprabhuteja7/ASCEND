import { noStoreJson } from '@/lib/auth/http'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createSupabaseServerClient()
  if (!supabase) {
    return noStoreJson({ authenticated: false, user: null })
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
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
