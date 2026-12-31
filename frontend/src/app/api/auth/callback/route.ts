import type { EmailOtpType } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { fetchServerProfile } from '@/lib/api/serverProfile'
import { sanitizeRedirectPath } from '@/lib/auth/validation'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>(['signup', 'recovery', 'email', 'email_change'])

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient()
  if (!supabase) {
    return NextResponse.redirect(new URL('/login?error=auth_unconfigured', request.url))
  }

  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const typeParam = searchParams.get('type')
  const safeNext = sanitizeRedirectPath(searchParams.get('next'), '/onboarding')

  let authOk = false
  let verifiedAccessToken: string | undefined
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    authOk = !error
    verifiedAccessToken = data.session?.access_token
  } else if (tokenHash && typeParam && ALLOWED_OTP_TYPES.has(typeParam as EmailOtpType)) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: typeParam as EmailOtpType,
    })
    authOk = !error
    verifiedAccessToken = data.session?.access_token
  }

  if (!authOk) {
    return NextResponse.redirect(new URL('/login?error=verification_failed', request.url))
  }

  if (safeNext === '/reset-password' || typeParam === 'recovery') {
    const res = NextResponse.redirect(new URL('/reset-password', request.url))
    res.headers.set('Cache-Control', 'no-store, private')
    return res
  }

  const { profile } = await fetchServerProfile(verifiedAccessToken)
  const destination = profile?.onboarding_completed ? '/dashboard' : safeNext
  const res = NextResponse.redirect(new URL(destination, request.url))
  res.headers.set('Cache-Control', 'no-store, private')
  return res
}
