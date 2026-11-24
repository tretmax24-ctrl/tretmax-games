import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from '@/app/ErrorBoundary'

function ThrowingChild(): JSX.Element {
  throw new Error('Boom from child')
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows an alert with the error message and a retry action when a child throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    // jsdom's location.reload is non-configurable, so the retry side effect is injected.
    const onRetry = vi.fn()

    render(
      <ErrorBoundary onRetry={onRetry}>
        <ThrowingChild />
      </ErrorBoundary>,
    )

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong')
    expect(alert).toHaveTextContent('Boom from child')

    fireEvent.click(screen.getByRole('button', { name: /Try again/ }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('renders children normally when nothing throws', () => {
    render(
      <ErrorBoundary>
        <div>All good</div>
      </ErrorBoundary>,
    )

    expect(screen.getByText('All good')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
