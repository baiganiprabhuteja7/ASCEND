import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PasswordInput } from '@/components/ui/PasswordInput'
import {
  sanitizeRedirectPath,
  validatePasswordStrength,
  validateSignupPayload,
} from '@/lib/auth/validation'

describe('Auth validation helpers', () => {
  it('enforces strong 12+ character password complexity', () => {
    expect(validatePasswordStrength('short')).toMatch(/12 and 128/)
    expect(validatePasswordStrength('lowercaseonly12!')).toMatch(/uppercase/)
    expect(validatePasswordStrength('StrongPassword123!')).toBeNull()
  })

  it('prevents open redirects in sanitizeRedirectPath', () => {
    expect(sanitizeRedirectPath('/dashboard')).toBe('/dashboard')
    expect(sanitizeRedirectPath('/onboarding?step=2')).toBe('/onboarding?step=2')
    expect(sanitizeRedirectPath('https://evil.example')).toBe('/dashboard')
    expect(sanitizeRedirectPath('//evil.example')).toBe('/dashboard')
    expect(sanitizeRedirectPath('/\\evil')).toBe('/dashboard')
  })

  it('validates signup payload and trims display name', () => {
    const mismatch = validateSignupPayload({
      fullName: 'Alex',
      email: 'alex@example.com',
      password: 'StrongPassword123!',
      confirmPassword: 'DifferentPassword123!',
    })
    expect(mismatch).toEqual({ ok: false, message: 'Passwords do not match.' })

    const valid = validateSignupPayload({
      fullName: '  Alex Builder  ',
      email: ' ALEX@EXAMPLE.COM ',
      password: 'StrongPassword123!',
      confirmPassword: 'StrongPassword123!',
    })
    expect(valid).toEqual({
      ok: true,
      fullName: 'Alex Builder',
      email: 'alex@example.com',
      password: 'StrongPassword123!',
    })
  })
})

describe('PasswordInput visibility toggle', () => {
  it('toggles password masking and accessible label', () => {
    render(<PasswordInput label="Password" />)
    const input = screen.getByLabelText('Password') as HTMLInputElement
    expect(input.type).toBe('password')

    const toggle = screen.getByRole('button', { name: 'Show password' })
    fireEvent.click(toggle)
    expect(input.type).toBe('text')
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})
