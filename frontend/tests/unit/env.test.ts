import { afterEach, describe, expect, it } from 'vitest'
import { getPublicEnv, getServerEnv } from '@/lib/env'

describe('Client-side environment guard', () => {
  const originalSupabase = process.env.NEXT_PUBLIC_SUPABASE_URL

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabase
  })

  it('blocks getServerEnv() from running in browser/jsdom environments', () => {
    expect(() => getServerEnv()).toThrow(/only be called on the server/)
  })

  it('rejects non-http protocols on SUPABASE_URL', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'javascript:alert(1)'
    expect(() => getPublicEnv()).toThrow(/http or https/)
  })
})
