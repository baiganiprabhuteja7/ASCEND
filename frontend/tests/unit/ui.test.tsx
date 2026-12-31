import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ThemeProvider } from '@/components/layout/ThemeProvider'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Input } from '@/components/ui/Input'

describe('Foundational UI Components', () => {
  it('renders Button loading and disabled states', () => {
    render(
      <Button loading variant="primary">
        Save goal
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Save goal' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })

  it('wires Input label and error alert via aria-describedby', () => {
    render(<Input label="Goal title" error="Enter at least 3 characters." />)
    const input = screen.getByLabelText('Goal title')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter at least 3 characters.')
  })

  it('toggles dark and light themes via ThemeProvider', () => {
    localStorage.clear()
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    )
    const toggle = screen.getByRole('button', { name: /switch to light theme/i })
    fireEvent.click(toggle)
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(localStorage.getItem('ascend-theme')).toBe('light')
  })

  it('renders EmptyState and ErrorBanner cleanly', () => {
    render(
      <>
        <EmptyState title="No goals yet" description="Create your first goal." />
        <ErrorBanner message="Network timeout" />
      </>,
    )
    expect(screen.getByText('No goals yet')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Network timeout')
  })
})
