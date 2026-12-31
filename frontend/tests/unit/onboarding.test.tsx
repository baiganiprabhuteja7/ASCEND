import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { OnboardingWizard } from '@/components/domain/OnboardingWizard'
import { ThemeProvider } from '@/components/layout/ThemeProvider'
import type { ProfileRead } from '@/types/api'

const pushMock = vi.fn()
const refreshMock = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}))

const sampleProfile: ProfileRead = {
  id: '00000000-0000-0000-0000-000000000001',
  full_name: 'Avery Builder',
  email: 'avery@example.com',
  timezone: 'UTC',
  theme: 'dark',
  default_weekly_hours: 6,
  default_skill_level: 'beginner',
  preferred_learning_style: 'mixed',
  learning_interests: ['Python'],
  growth_objectives: 'Ship a small web app.',
  default_constraints: '',
  capacity_mode: 'per_goal',
  onboarding_step: 2,
  onboarding_completed: false,
  created_at: '2026-12-16T00:00:00Z',
  updated_at: '2026-12-16T00:00:00Z',
}

describe('OnboardingWizard', () => {
  it('resumes at persisted onboarding_step and allows skipping optional step 2', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ...sampleProfile, onboarding_step: 3 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    render(
      <ThemeProvider>
        <OnboardingWizard initialProfile={sampleProfile} />
      </ThemeProvider>,
    )

    expect(screen.getByText('Step 2 of 3 · Workspace Setup')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Python' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))

    await waitFor(() => {
      expect(screen.getByText('Step 3 of 3 · Workspace Setup')).toBeInTheDocument()
    })

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/profile',
      expect.objectContaining({
        method: 'PATCH',
      }),
    )
    fetchSpy.mockRestore()
  })
})
