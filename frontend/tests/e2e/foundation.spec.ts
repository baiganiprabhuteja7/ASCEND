import { expect, test } from '@playwright/test'

const ARTIFACT_DIR =
  process.env.PLAYWRIGHT_SCREENSHOT_DIR || './test-results/screenshots'

test.describe('Phase 6 Auth & Foundation E2E', () => {
  test('landing page renders CTAs, toggles theme, and shows connectivity card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Turn goals into structured, measurable growth.',
    )
    await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: /get started/i })).toBeVisible()
    await expect(page.getByText('Full-Stack Connectivity')).toBeVisible()
    await expect(page.getByText('OK', { exact: true })).toBeVisible()

    await page.screenshot({ path: `${ARTIFACT_DIR}/landing-dark.png`, fullPage: true })

    const themeToggle = page.getByRole('button', { name: /switch to light theme/i })
    await themeToggle.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.screenshot({ path: `${ARTIFACT_DIR}/landing-light.png`, fullPage: true })
  })

  test('auth pages validate input, toggle password visibility, and support mobile layout', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/signup')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Create account')

    await page.getByLabel('Display name').fill('Test Builder')
    await page.getByLabel('Email address').fill('invalid-email')
    await page.getByLabel('Password', { exact: true }).fill('weak')
    await page.getByRole('button', { name: 'Show password' }).click()
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
    await page.screenshot({ path: `${ARTIFACT_DIR}/signup-desktop.png`, fullPage: true })

    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'valid email' })).toBeVisible()

    // Mobile responsive check on login
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/login')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Sign in to Ascend')
    await page.screenshot({ path: `${ARTIFACT_DIR}/login-mobile.png`, fullPage: true })

    await page.goto('/forgot-password')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Forgot password')
    await page.screenshot({ path: `${ARTIFACT_DIR}/forgot-password.png`, fullPage: true })

    await page.goto('/verify-email')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Check your inbox')

    await page.goto('/reset-password')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Reset password')
  })

  test('unauthenticated requests redirect and CSRF/cache headers are enforced', async ({
    page,
    request,
  }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/)

    await page.goto('/onboarding')
    await expect(page).toHaveURL(/\/login\?next=%2Fonboarding/)

    const csrfBlocked = await request.post('/api/auth/login', {
      headers: { Origin: 'https://evil.example' },
      data: { email: 'user@example.com', password: 'StrongPassword123!' },
    })
    expect(csrfBlocked.status()).toBe(403)
    expect(csrfBlocked.headers()['cache-control']).toContain('no-store')

    const sessionRes = await request.get('/api/auth/session')
    expect(sessionRes.status()).toBe(200)
    expect(sessionRes.headers()['cache-control']).toContain('no-store')
    expect(await sessionRes.json()).toEqual({ authenticated: false, user: null })
  })
})
