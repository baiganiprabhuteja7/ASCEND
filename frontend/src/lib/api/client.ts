import type {
  ApiErrorPayload,
  HealthResponse,
  OnboardingCompletePayload,
  ProfileRead,
  ProfileUpdatePayload,
} from '@/types/api'

const REQUEST_TIMEOUT_MS = 10_000

export class ApiClientError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = code
  }
}

async function rawSameOriginFetch<T>(fullPath: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController()
  const timeoutId = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  const callerSignal = init.signal
  const abortFromCaller = () => controller.abort(callerSignal?.reason)
  callerSignal?.addEventListener('abort', abortFromCaller, { once: true })

  try {
    const response = await fetch(fullPath, {
      ...init,
      signal: controller.signal,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    })

    if (!response.ok) {
      let payload: ApiErrorPayload | null = null
      try {
        payload = (await response.json()) as ApiErrorPayload
      } catch {
        payload = null
      }
      const message =
        payload?.error?.message ?? `Request failed (${response.status} ${response.statusText})`
      const code = payload?.error?.code ?? `HTTP_${response.status}`
      throw new ApiClientError(message, response.status, code)
    }

    if (response.status === 204) {
      return undefined as T
    }

    return (await response.json()) as T
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error
    }
    if (controller.signal.aborted && !callerSignal?.aborted) {
      throw new ApiClientError(
        'The request timed out. Check that the backend API is running and retry.',
        0,
        'TIMEOUT',
      )
    }
    if (error instanceof TypeError) {
      throw new ApiClientError(
        'Could not reach the Ascend server. Check your connection and retry.',
        0,
        'NETWORK_ERROR',
      )
    }
    throw error
  } finally {
    globalThis.clearTimeout(timeoutId)
    callerSignal?.removeEventListener('abort', abortFromCaller)
  }
}

export function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return rawSameOriginFetch<T>(`/api/v1${path}`, init)
}

export function authFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return rawSameOriginFetch<T>(`/api/auth${path}`, init)
}

export function fetchSystemHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/health', { signal })
}

export function fetchProfile(signal?: AbortSignal): Promise<ProfileRead> {
  return apiFetch<ProfileRead>('/profile', { signal })
}

export function updateProfile(payload: ProfileUpdatePayload): Promise<ProfileRead> {
  return apiFetch<ProfileRead>('/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function completeOnboarding(payload: OnboardingCompletePayload): Promise<ProfileRead> {
  return apiFetch<ProfileRead>('/profile/onboarding', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
