'use client'

import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useTheme } from './ThemeProvider'

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const nextLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <Button
      variant="secondary"
      onClick={toggleTheme}
      aria-label={nextLabel}
      title={nextLabel}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
      <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
    </Button>
  )
}
