'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Brand } from '@/components/layout/Brand'
import { useTheme } from '@/components/layout/ThemeProvider'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Input'
import { authFetch, completeOnboarding, updateProfile } from '@/lib/api/client'
import type { ProfileRead } from '@/types/api'
import styles from './OnboardingWizard.module.css'

const SUGGESTED_INTERESTS = [
  'Software Engineering',
  'Python',
  'Web Development',
  'Writing & Communication',
  'Data & Analysis',
  'Community Impact',
  'Design Craft',
  'Leadership',
]

const LEARNING_STYLES = [
  { value: 'mixed', label: 'Balanced mix of approaches' },
  { value: 'hands_on', label: 'Hands-on practice & small projects' },
  { value: 'reading', label: 'Reading & structured notes' },
  { value: 'visual', label: 'Visual walkthroughs & examples' },
  { value: 'guided', label: 'Short guided daily steps' },
]

interface OnboardingWizardProps {
  initialProfile: ProfileRead
}

export function OnboardingWizard({ initialProfile }: OnboardingWizardProps) {
  const router = useRouter()
  const { setTheme } = useTheme()

  const initialStep = Math.min(3, Math.max(1, initialProfile.onboarding_step || 1))
  const [step, setStep] = useState<number>(initialStep)
  const [fullName, setFullName] = useState(initialProfile.full_name)
  const [timezone, setTimezone] = useState(initialProfile.timezone || 'UTC')
  const [learningInterests, setLearningInterests] = useState<string[]>(
    initialProfile.learning_interests ?? [],
  )
  const [customInterest, setCustomInterest] = useState('')
  const [growthObjectives, setGrowthObjectives] = useState(initialProfile.growth_objectives ?? '')
  const [weeklyHours, setWeeklyHours] = useState(String(initialProfile.default_weekly_hours || 5))
  const [learningStyle, setLearningStyle] = useState(
    initialProfile.preferred_learning_style || 'mixed',
  )
  const [selectedTheme, setSelectedTheme] = useState<'dark' | 'light'>(initialProfile.theme)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  function detectBrowserTimezone() {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (detected) {
      setTimezone(detected)
    }
  }

  function toggleInterest(label: string) {
    setLearningInterests((current) =>
      current.includes(label) ? current.filter((item) => item !== label) : [...current, label],
    )
  }

  function addCustomInterest() {
    const cleaned = customInterest.trim()
    if (!cleaned || cleaned.length > 60) return
    if (!learningInterests.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setLearningInterests((current) => [...current, cleaned].slice(0, 15))
    }
    setCustomInterest('')
  }

  async function saveStepOne(event: FormEvent) {
    event.preventDefault()
    setError('')
    const trimmedName = fullName.trim()
    if (trimmedName.length < 2) {
      setError('Display name must contain at least two characters.')
      return
    }
    setIsSaving(true)
    try {
      await updateProfile({
        full_name: trimmedName,
        timezone: timezone.trim() || 'UTC',
        onboarding_step: 2,
      })
      setStep(2)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile details.')
    } finally {
      setIsSaving(false)
    }
  }

  async function saveStepTwo(skipOptional: boolean) {
    setError('')
    setIsSaving(true)
    try {
      await updateProfile({
        learning_interests: skipOptional ? [] : learningInterests,
        growth_objectives: skipOptional ? '' : growthObjectives.trim(),
        onboarding_step: 3,
      })
      if (skipOptional) {
        setLearningInterests([])
        setGrowthObjectives('')
      }
      setStep(3)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your learning goals.')
    } finally {
      setIsSaving(false)
    }
  }

  async function finishOnboarding(event: FormEvent) {
    event.preventDefault()
    setError('')
    const parsedHours = Number(weeklyHours)
    if (!Number.isInteger(parsedHours) || parsedHours < 1 || parsedHours > 168) {
      setError('Weekly available hours must be a whole number between 1 and 168.')
      return
    }

    setIsSaving(true)
    try {
      await completeOnboarding({
        full_name: fullName.trim() || undefined,
        timezone: timezone.trim() || 'UTC',
        learning_interests: learningInterests,
        growth_objectives: growthObjectives.trim(),
        default_weekly_hours: parsedHours,
        preferred_learning_style: learningStyle,
        theme: selectedTheme,
      })
      router.push('/dashboard')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete onboarding.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleLogout() {
    await authFetch('/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  const progressPercent = Math.round((step / 3) * 100)

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Brand isAuthenticated />
        <div className={styles.headerActions}>
          <ThemeToggle />
          <Button variant="ghost" onClick={() => void handleLogout()}>
            <Icon name="logOut" size={15} />
            Sign out
          </Button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.stepHeader}>
          <Badge tone="accent">Step {step} of 3 · Workspace Setup</Badge>
          <div className={styles.progressTrack} aria-label={`Onboarding step ${step} of 3`}>
            <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
          </div>
          <h1 className={styles.stepTitle}>
            {step === 1
              ? 'Personalize your profile'
              : step === 2
                ? 'What would you like to grow toward?'
                : 'Set your pace and preferences'}
          </h1>
          <p className={styles.stepSubtitle}>
            Your progress saves after each step so you can pause or refresh anytime.
          </p>
        </div>

        <Card>
          {error ? <ErrorBanner message={error} /> : null}

          {step === 1 ? (
            <form className={styles.form} onSubmit={saveStepOne} noValidate>
              <Input
                label="Display name"
                name="fullName"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                minLength={2}
                maxLength={120}
                required
              />

              <div className={styles.rowWithAction}>
                <Input
                  label="Time zone"
                  name="timezone"
                  helperText="Used to keep your daily agenda and deadlines accurate."
                  value={timezone}
                  onChange={(event) => setTimezone(event.target.value)}
                  required
                />
                <Button variant="secondary" onClick={detectBrowserTimezone}>
                  <Icon name="globe" size={14} />
                  Detect
                </Button>
              </div>

              <div className={styles.actions}>
                <span className={styles.stepSubtitle}>Required before entering workspace</span>
                <Button type="submit" loading={isSaving}>
                  Save & continue
                  <Icon name="arrowRight" size={15} />
                </Button>
              </div>
            </form>
          ) : null}

          {step === 2 ? (
            <div className={styles.form}>
              <div className={styles.fieldGroup}>
                <span className={styles.label}>Learning interests (optional)</span>
                <div className={styles.chipGrid}>
                  {SUGGESTED_INTERESTS.map((interest) => {
                    const selected = learningInterests.includes(interest)
                    return (
                      <button
                        key={interest}
                        type="button"
                        className={`${styles.chip} ${selected ? styles.chipSelected : ''}`}
                        aria-pressed={selected}
                        onClick={() => toggleInterest(interest)}
                      >
                        {selected ? <Icon name="check" size={13} /> : null}
                        <span>{interest}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className={styles.rowWithAction}>
                <Input
                  label="Add another interest (optional)"
                  value={customInterest}
                  placeholder="e.g. Public speaking"
                  maxLength={60}
                  onChange={(event) => setCustomInterest(event.target.value)}
                />
                <Button variant="secondary" onClick={addCustomInterest}>
                  <Icon name="plus" size={14} />
                  Add
                </Button>
              </div>

              <div className={styles.fieldGroup}>
                <label htmlFor="growthObjectives" className={styles.label}>
                  Personal growth objectives (optional)
                </label>
                <textarea
                  id="growthObjectives"
                  className={styles.textarea}
                  placeholder="What skills or real-world outcomes matter most over the next few months?"
                  maxLength={1000}
                  value={growthObjectives}
                  onChange={(event) => setGrowthObjectives(event.target.value)}
                />
              </div>

              <div className={styles.actions}>
                <Button variant="ghost" onClick={() => setStep(1)} disabled={isSaving}>
                  Back
                </Button>
                <div className={styles.actionGroup}>
                  <Button
                    variant="secondary"
                    onClick={() => void saveStepTwo(true)}
                    disabled={isSaving}
                  >
                    Skip for now
                  </Button>
                  <Button onClick={() => void saveStepTwo(false)} loading={isSaving}>
                    Save & continue
                    <Icon name="arrowRight" size={15} />
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <form className={styles.form} onSubmit={finishOnboarding} noValidate>
              <Input
                label="Weekly available hours"
                name="weeklyHours"
                type="number"
                min={1}
                max={168}
                helperText="Default weekly capacity used when generating deterministic plans."
                value={weeklyHours}
                onChange={(event) => setWeeklyHours(event.target.value)}
                required
              />

              <div className={styles.fieldGroup}>
                <label htmlFor="learningStyle" className={styles.label}>
                  Preferred learning style
                </label>
                <select
                  id="learningStyle"
                  className={styles.select}
                  value={learningStyle}
                  onChange={(event) => setLearningStyle(event.target.value)}
                >
                  {LEARNING_STYLES.map((style) => (
                    <option key={style.value} value={style.value}>
                      {style.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.fieldGroup}>
                <span className={styles.label}>Theme preference</span>
                <div className={styles.themeCards}>
                  {(['dark', 'light'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={`${styles.themeOption} ${
                        selectedTheme === mode ? styles.themeOptionActive : ''
                      }`}
                      aria-pressed={selectedTheme === mode}
                      onClick={() => {
                        setSelectedTheme(mode)
                        setTheme(mode)
                      }}
                    >
                      <Icon name={mode === 'dark' ? 'moon' : 'sun'} size={18} />
                      <span>{mode === 'dark' ? 'Dark workspace' : 'Light workspace'}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.actions}>
                <Button variant="ghost" onClick={() => setStep(2)} disabled={isSaving}>
                  Back
                </Button>
                <Button type="submit" loading={isSaving}>
                  Finish & open dashboard
                  <Icon name="arrowRight" size={15} />
                </Button>
              </div>
            </form>
          ) : null}
        </Card>
      </main>
    </div>
  )
}
