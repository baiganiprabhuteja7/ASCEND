export const PASSWORD_POLICY_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]).{12,128}$/

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

export function isValidEmail(email: string): boolean {
  return email.length > 3 && email.length <= 320 && EMAIL_REGEX.test(email)
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 12 || password.length > 128) {
    return 'Password must be between 12 and 128 characters.'
  }
  if (!PASSWORD_POLICY_REGEX.test(password)) {
    return 'Include uppercase, lowercase, a number, and an ASCII symbol.'
  }
  return null
}

export function sanitizeRedirectPath(rawNext: string | null | undefined, fallback = '/dashboard'): string {
  if (!rawNext) return fallback
  const trimmed = rawNext.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback
  }
  return trimmed
}

export function validateSignupPayload(input: {
  fullName?: unknown
  email?: unknown
  password?: unknown
  confirmPassword?: unknown
}):
  | { ok: true; fullName: string; email: string; password: string }
  | { ok: false; message: string } {
  const fullName = typeof input.fullName === 'string' ? input.fullName.trim() : ''
  const email = typeof input.email === 'string' ? normalizeEmail(input.email) : ''
  const password = typeof input.password === 'string' ? input.password : ''
  const confirmPassword = typeof input.confirmPassword === 'string' ? input.confirmPassword : ''

  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, message: 'Enter a display name between 2 and 120 characters.' }
  }
  if (!isValidEmail(email)) {
    return { ok: false, message: 'Enter a valid email address.' }
  }
  const passwordError = validatePasswordStrength(password)
  if (passwordError) {
    return { ok: false, message: passwordError }
  }
  if (password !== confirmPassword) {
    return { ok: false, message: 'Passwords do not match.' }
  }
  return { ok: true, fullName, email, password }
}
