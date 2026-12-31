// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest'
import { getServerEnv } from '@/lib/env'

describe('Server environment configuration', () => {
  const originalBackend = process.env.BACKEND_API_URL

  afterEach(() => {
    process.env.BACKEND_API_URL = originalBackend
  })

  it('returns default BACKEND_API_URL when unset on the server', () => {
    delete process.env.BACKEND_API_URL
    const env = getServerEnv()
    expect(env.backendApiUrl).toBe('http://127.0.0.1:8000')
  })
})
