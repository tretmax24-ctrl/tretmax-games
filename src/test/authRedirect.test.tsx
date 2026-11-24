import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AuthPage } from '@/pages/AuthPage'
import { useAuth } from '@/store/useAuth'

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname}</span>
}

function renderAuth(from?: string) {
  const entry = from === undefined ? '/auth' : { pathname: '/auth', state: { from } }
  const view = render(
    <MemoryRouter initialEntries={[entry]}>
      <LocationProbe />
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="*" element={<div>Unknown destination</div>} />
      </Routes>
    </MemoryRouter>,
  )
  return view.container
}

async function submitSignIn(container: HTMLElement) {
  fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
    target: { value: 'player@example.com' },
  })
  fireEvent.change(screen.getByPlaceholderText('At least 6 characters'), {
    target: { value: 'secret123' },
  })
  fireEvent.click(container.querySelector('button[type="submit"]')!)
  await waitFor(() => expect(screen.getByTestId('location')).not.toHaveTextContent('/auth'))
}

describe('auth redirect validation', () => {
  beforeEach(() => {
    localStorage.clear()
    useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
  })

  it('follows a valid internal absolute path', async () => {
    const container = renderAuth('/tournaments')

    await submitSignIn(container)

    expect(screen.getByTestId('location')).toHaveTextContent('/tournaments')
  })

  it('falls back for a protocol-relative URL', async () => {
    const container = renderAuth('//evil.example')

    await submitSignIn(container)

    expect(screen.getByTestId('location')).toHaveTextContent('/dashboard')
  })

  it('falls back for an absolute URL', async () => {
    const container = renderAuth('https://evil.example')

    await submitSignIn(container)

    expect(screen.getByTestId('location')).toHaveTextContent('/dashboard')
  })

  it('falls back when no redirect state is provided', async () => {
    const container = renderAuth()

    await submitSignIn(container)

    expect(screen.getByTestId('location')).toHaveTextContent('/dashboard')
  })
})
