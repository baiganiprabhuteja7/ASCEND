export interface HealthResponse {
  status: 'ok' | 'degraded'
  service: string
  version: string
  environment: string
  database: 'connected' | 'unconfigured' | 'error'
}

export interface ProfileRead {
  id: string
  full_name: string
  email: string
  timezone: string
  theme: 'dark' | 'light'
  default_weekly_hours: number
  default_skill_level: string
  preferred_learning_style: string
  learning_interests: string[]
  growth_objectives: string
  default_constraints: string
  capacity_mode: 'per_goal' | 'global'
  onboarding_step: number
  onboarding_completed: boolean
  created_at: string
  updated_at: string
}

export interface ProfileUpdatePayload {
  full_name?: string
  timezone?: string
  theme?: 'dark' | 'light'
  default_weekly_hours?: number
  default_skill_level?: string
  preferred_learning_style?: string
  learning_interests?: string[]
  growth_objectives?: string
  default_constraints?: string
  capacity_mode?: 'per_goal' | 'global'
  onboarding_step?: number
}

export interface OnboardingCompletePayload {
  full_name?: string
  timezone: string
  learning_interests: string[]
  growth_objectives: string
  default_weekly_hours: number
  preferred_learning_style: string
  theme: 'dark' | 'light'
}

export interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
}
