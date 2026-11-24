import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const PROFILE_ERROR = 'This account has no player profile. Ask an administrator to restore it before signing in.'

const setSupabaseEnv = () => {
  vi.stubEnv('VITE_DATA_SOURCE', 'supabase')
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
}

describe('RequireAuth profile restoration error', () => {
  beforeEach(() => {
    vi.resetModules()
    setSupabaseEnv()
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    localStorage.clear()
  })

  it('shows the stored auth error with a working retry action', async () => {
    const { useAuth } = await import('@/store/useAuth')
    const { RequireAuth } = await import('@/app/RequireAuth')
    const initialize = vi.fn()
    useAuth.setState({
      playerId: null,
      email: null,
      role: 'player',
      handle: null,
      loading: false,
      initialized: false,
      authError: PROFILE_ERROR,
      initialize,
    })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <RequireAuth><div>Private dashboard</div></RequireAuth>
      </MemoryRouter>,
    )

    expect(screen.getByText('Session check failed')).toBeInTheDocument()
    expect(screen.getByText(PROFILE_ERROR)).toBeInTheDocument()
    expect(screen.queryByText('We could not reach Supabase to verify your session. Check your connection and try again.')).toBeNull()
    expect(screen.queryByText('Private dashboard')).toBeNull()
    const retry = screen.getByRole('button', { name: /Retry/ })
    fireEvent.click(retry)
    expect(initialize).toHaveBeenCalledOnce()
  })

  it('keeps the connection message when no auth error is stored', async () => {
    const { useAuth } = await import('@/store/useAuth')
    const { RequireAuth } = await import('@/app/RequireAuth')
    useAuth.setState({
      playerId: null,
      email: null,
      role: 'player',
      handle: null,
      loading: false,
      initialized: false,
      authError: null,
    })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <RequireAuth><div>Private dashboard</div></RequireAuth>
      </MemoryRouter>,
    )

    expect(screen.getByText('We could not reach Supabase to verify your session. Check your connection and try again.')).toBeInTheDocument()
    expect(screen.queryByText(PROFILE_ERROR)).toBeNull()
  })
})
