import type { NavItem } from '@/components/layout/AppShell'

export const WORKSPACE_NAV: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: 'home' },
  { href: '/planner', label: 'Planner', icon: 'calendar' },
  { href: '/tasks', label: 'Tasks', icon: 'checkSquare' },
  { href: '/goals', label: 'Goals', icon: 'target' },
  { href: '/progress', label: 'Progress', icon: 'barChart' },
  { href: '/challenges', label: 'Challenges', icon: 'flag' },
  { href: '/portfolio', label: 'Portfolio', icon: 'briefcase' },
  { href: '/journal', label: 'Journal', icon: 'book' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
]

export const GOAL_CATEGORIES = [
  'Coding & Tech',
  'Career & Leadership',
  'Design & Creative',
  'Language & Communication',
  'Community & Impact',
  'Health & Habits',
  'Other',
] as const

export const SKILL_LEVELS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
] as const

export const LEARNING_STYLES = [
  { value: 'mixed', label: 'Balanced mix of approaches' },
  { value: 'hands_on', label: 'Hands-on practice & small projects' },
  { value: 'reading', label: 'Reading & structured notes' },
  { value: 'visual', label: 'Visual walkthroughs & examples' },
  { value: 'guided', label: 'Short guided daily steps' },
] as const

export function formatMinutes(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return '0m'
  const hrs = Math.floor(minutes / 60)
  const mins = minutes % 60
  if (hrs === 0) return `${mins}m`
  if (mins === 0) return `${hrs}h`
  return `${hrs}h ${mins}m`
}

export function formatDateLabel(isoDate: string | null | undefined): string {
  if (!isoDate) return 'No date'
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  const year = Number(parts[0])
  const month = Number(parts[1]) - 1
  const day = Number(parts[2])
  const d = new Date(Date.UTC(year, month, day))
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d)
}

export function getLocalTodayIso(timezone = 'UTC'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date())
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }).format(new Date())
  }
}

export function formatTimestamp(isoString: string, timezone = 'UTC'): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone,
    }).format(new Date(isoString))
  } catch {
    return isoString.slice(0, 16).replace('T', ' ')
  }
}
