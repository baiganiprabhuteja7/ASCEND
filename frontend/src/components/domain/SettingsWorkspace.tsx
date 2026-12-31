'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { useTheme } from '@/components/layout/ThemeProvider'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { SelectField, TextareaField } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { PasswordInput } from '@/components/ui/PasswordInput'
import { ToastBanner } from '@/components/ui/ToastBanner'
import { deleteAccount, exportUserData, updateProfile } from '@/lib/api/client'
import { validatePasswordStrength } from '@/lib/auth/validation'
import { LEARNING_STYLES, SKILL_LEVELS } from '@/lib/workspace'
import type { ProfileRead } from '@/types/api'
import formStyles from './DomainForms.module.css'
import styles from './WorkspacePages.module.css'
import { WorkspaceShell } from './WorkspaceShell'

interface SettingsWorkspaceProps {
  initialProfile: ProfileRead
}

export function SettingsWorkspace({ initialProfile }: SettingsWorkspaceProps) {
  const router = useRouter()
  const { setTheme } = useTheme()
  const [profile, setProfile] = useState<ProfileRead>(initialProfile)
  const [fullName, setFullName] = useState(initialProfile.full_name)
  const [timezone, setTimezone] = useState(initialProfile.timezone)
  const [themePref, setThemePref] = useState<'dark' | 'light'>(initialProfile.theme)
  const [weeklyHours, setWeeklyHours] = useState(String(initialProfile.default_weekly_hours))
  const [skillLevel, setSkillLevel] = useState(initialProfile.default_skill_level)
  const [learningStyle, setLearningStyle] = useState(initialProfile.preferred_learning_style)
  const [constraints, setConstraints] = useState(initialProfile.default_constraints)
  const [capacityMode, setCapacityMode] = useState<'per_goal' | 'global'>(
    initialProfile.capacity_mode === 'global' ? 'global' : 'per_goal',
  )

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    const hrs = Number(weeklyHours)
    if (!Number.isInteger(hrs) || hrs < 1 || hrs > 168) {
      setError('Weekly hours must be a whole number between 1 and 168.')
      return
    }
    if (fullName.trim().length < 2) {
      setError('Display name must be at least 2 characters.')
      return
    }
    setSavingProfile(true)
    try {
      const updated = await updateProfile({
        full_name: fullName.trim(),
        timezone: timezone.trim() || 'UTC',
        theme: themePref,
        default_weekly_hours: hrs,
        default_skill_level: skillLevel,
        preferred_learning_style: learningStyle,
        default_constraints: constraints.trim(),
        capacity_mode: capacityMode,
      })
      setProfile(updated)
      setTheme(updated.theme)
      setNotice('Profile and workspace preferences saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    const pwdError = validatePasswordStrength(newPassword)
    if (pwdError) {
      setError(pwdError)
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setSavingPassword(true)
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword }),
      })
      const data = (await res.json()) as { error?: { message?: string } }
      if (!res.ok) {
        throw new Error(data.error?.message || 'Could not update password.')
      }
      setNewPassword('')
      setConfirmPassword('')
      setNotice('Password updated cleanly.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password.')
    } finally {
      setSavingPassword(false)
    }
  }

  async function handleExport() {
    setExporting(true)
    setError('')
    try {
      const data = await exportUserData()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `ascend-export-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setNotice('Exported your personal workspace data as JSON.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not export data.')
    } finally {
      setExporting(false)
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true)
    setError('')
    try {
      await deleteAccount()
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
      router.push('/')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete account.')
      setDeleting(false)
    }
  }

  return (
    <WorkspaceShell title="Account Settings" activePath="/settings" profile={profile}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Workspace & Privacy Controls</span>
            <h1 className={styles.title}>Account Settings</h1>
            <p className={styles.subtitle}>
              Manage your profile, planning defaults, password, data export, and account privacy.
            </p>
          </div>
          <Badge tone="success">Private RLS Workspace</Badge>
        </header>

        {notice ? <ToastBanner message={notice} onDismiss={() => setNotice('')} /> : null}
        {error ? <ErrorBanner message={error} /> : null}

        <div className={styles.twoCol}>
          <Card>
            <h2 className={styles.sectionTitle} style={{ marginBottom: '12px' }}>
              Profile & Planning Defaults
            </h2>
            <form className={formStyles.form} onSubmit={handleSaveProfile} noValidate>
              <Input
                label="Display name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <div className={formStyles.rowTwo}>
                <Input
                  label="Timezone (IANA)"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                />
                <SelectField
                  label="Theme"
                  value={themePref}
                  onChange={(e) => setThemePref(e.target.value as 'dark' | 'light')}
                >
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                </SelectField>
              </div>
              <div className={formStyles.rowTwo}>
                <Input
                  label="Default weekly hours"
                  type="number"
                  min={1}
                  max={168}
                  value={weeklyHours}
                  onChange={(e) => setWeeklyHours(e.target.value)}
                />
                <SelectField
                  label="Capacity budget mode"
                  value={capacityMode}
                  onChange={(e) => setCapacityMode(e.target.value as 'per_goal' | 'global')}
                >
                  <option value="per_goal">Per-goal weekly budget</option>
                  <option value="global">Shared cross-goal budget</option>
                </SelectField>
              </div>
              <div className={formStyles.rowTwo}>
                <SelectField
                  label="Default skill level"
                  value={skillLevel}
                  onChange={(e) => setSkillLevel(e.target.value)}
                >
                  {SKILL_LEVELS.map((lvl) => (
                    <option key={lvl.value} value={lvl.value}>
                      {lvl.label}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label="Preferred learning style"
                  value={learningStyle}
                  onChange={(e) => setLearningStyle(e.target.value)}
                >
                  {LEARNING_STYLES.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </SelectField>
              </div>
              <TextareaField
                label="Default constraints"
                rows={2}
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
              />
              <Button type="submit" loading={savingProfile}>
                Save preferences
              </Button>
            </form>
          </Card>

          <div className={styles.stack}>
            <Card>
              <h2 className={styles.sectionTitle} style={{ marginBottom: '12px' }}>
                Security & Password
              </h2>
              <form className={formStyles.form} onSubmit={handleChangePassword} noValidate>
                <PasswordInput
                  label="New password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 12 characters"
                />
                <PasswordInput
                  label="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
                <Button type="submit" variant="secondary" loading={savingPassword}>
                  Update password
                </Button>
              </form>
            </Card>

            <Card>
              <h2 className={styles.sectionTitle} style={{ marginBottom: '8px' }}>
                Data Export & Account Deletion
              </h2>
              <p className={styles.subtitle} style={{ marginBottom: '12px' }}>
                All user-owned records are isolated via PostgreSQL Row-Level Security. Export your full workspace at any time or permanently delete your workspace data.
              </p>
              <div className={styles.headerActions}>
                <Button variant="secondary" onClick={() => void handleExport()} loading={exporting}>
                  Export JSON data
                </Button>
                <Button variant="danger" onClick={() => setDeleteConfirmOpen(true)}>
                  Delete account data
                </Button>
              </div>
            </Card>
          </div>
        </div>

        <ConfirmDialog
          open={deleteConfirmOpen}
          title="Delete workspace data permanently?"
          message="This permanently removes your profile, goals, milestones, tasks, skills, contributions, and journal entries."
          confirmLabel="Delete permanently"
          isSubmitting={deleting}
          onConfirm={() => void handleDeleteAccount()}
          onCancel={() => setDeleteConfirmOpen(false)}
        />
      </div>
    </WorkspaceShell>
  )
}
