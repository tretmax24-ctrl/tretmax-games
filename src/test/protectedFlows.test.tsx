import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RequireAdmin } from '@/app/RequireAdmin'
import { RequireAuth } from '@/app/RequireAuth'
import { useAuth } from '@/store/useAuth'

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname}</span>
}

function wrap(children: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {children}
    </QueryClientProvider>
  )
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: 'Visitor' })
})

afterEach(() => {
  localStorage.clear()
})

describe('protected flows', () => {
  it('sends unauthenticated private routes to sign-in with a focusable action', async () => {
    render(
      wrap(
        <MemoryRouter initialEntries={['/dashboard']}>
          <LocationProbe />
          <Routes>
            <Route path="/dashboard" element={<RequireAuth><div>Private dashboard</div></RequireAuth>} />
            <Route path="/auth" element={<div>Authentication screen</div>} />
          </Routes>
        </MemoryRouter>,
      ),
    )

    expect(await screen.findByText('Sign in to continue')).toBeInTheDocument()
    expect(screen.queryByText('Private dashboard')).toBeNull()
    const signIn = screen.getByRole('link', { name: /Sign in/ })
    expect(signIn).toHaveAttribute('href', '/auth')
    signIn.focus()
    expect(signIn).toHaveFocus()
    fireEvent.click(signIn)
    expect(screen.getByTestId('location')).toHaveTextContent('/auth')
    expect(screen.getByText('Authentication screen')).toBeInTheDocument()
  })

  it('keeps the operations console behind an authorization gate', async () => {
    useAuth.setState({ playerId: 'p_you', email: 'player@tretmax.local', role: 'player', handle: 'Player' })

    render(
      wrap(
        <MemoryRouter initialEntries={['/admin/overview']}>
          <Routes>
            <Route path="/admin/*" element={<RequireAdmin><div>Private operations</div></RequireAdmin>} />
          </Routes>
        </MemoryRouter>,
      ),
    )

    expect(await screen.findByText('Operations access required')).toBeInTheDocument()
    expect(screen.queryByText('Private operations')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
  })

  it('admits an account with operations access', async () => {
    useAuth.setState({ playerId: 'p_you', email: 'operator@tretmax.local', role: 'admin', handle: 'Operator' })

    render(
      wrap(
        <MemoryRouter initialEntries={['/admin/overview']}>
          <Routes>
            <Route path="/admin/*" element={<RequireAdmin><div>Private operations</div></RequireAdmin>} />
          </Routes>
        </MemoryRouter>,
      ),
    )

    expect(await screen.findByText('Private operations')).toBeInTheDocument()
  })
})
