import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabaseAuthClient, type AuthClient } from '@/lib/authAdapter'
import { AuthPage } from '@/pages/AuthPage'
import { useAuth } from '@/store/useAuth'

const { mode, authMocks } = vi.hoisted(() => ({
  mode: { isSupabaseMode: false },
  authMocks: {
    signInWithGoogle: vi.fn(async (_redirectTo: string) => {}),
    getUser: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
}))

vi.mock('@/data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/data')>()
  return {
    ...actual,
    get isSupabaseMode() {
      return mode.isSupabaseMode
    },
  }
})

vi.mock('@/lib/authAdapter', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/authAdapter')>()
  return {
    ...actual,
    supabaseAuthClient: {
      auth: {
        getUser: authMocks.getUser,
        onAuthStateChange: authMocks.onAuthStateChange,
      },
    },
    signInWithGoogle: authMocks.signInWithGoogle,
  }
})

const oauthClient = (error: { message: string } | null = null) => {
  const signInWithOAuth = vi.fn(async () => ({ error }))
  return { client: { auth: { signInWithOAuth } } as unknown as AuthClient, signInWithOAuth }
}

const renderAuth = () => render(<MemoryRouter><AuthPage /></MemoryRouter>)

beforeEach(() => {
  mode.isSupabaseMode = false
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null, authError: null })
})

describe('Google sign-in adapter', () => {
  it('starts the Google OAuth flow with the requested redirect', async () => {
    const { signInWithGoogle } = await vi.importActual<typeof import('@/lib/authAdapter')>('@/lib/authAdapter')
    const { client, signInWithOAuth } = oauthClient()

    await signInWithGoogle(client, 'https://example.test/dashboard')

    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'https://example.test/dashboard' },
    })
  })

  it('throws the provider message when Google sign-in fails', async () => {
    const { signInWithGoogle } = await vi.importActual<typeof import('@/lib/authAdapter')>('@/lib/authAdapter')
    const { client } = oauthClient({ message: 'google unavailable' })

    await expect(signInWithGoogle(client, '/dashboard')).rejects.toThrow('google unavailable')
  })
})

describe('Google sign-in store action', () => {
  it('refuses Google sign-in in local mode without changing the session', async () => {
    useAuth.setState({ playerId: 'p_you', email: 'me@tretmax.local', role: 'player', handle: 'Me' })

    expect(useAuth.getState().signInWithGoogle).toBeTypeOf('function')
    await useAuth.getState().signInWithGoogle()

    expect(useAuth.getState().authError).toBe('Google sign-in requires Supabase mode.')
    expect(useAuth.getState()).toMatchObject({
      playerId: 'p_you',
      email: 'me@tretmax.local',
      role: 'player',
      handle: 'Me',
    })
    expect(authMocks.signInWithGoogle).not.toHaveBeenCalled()
  })

  it('redirects through the adapter in Supabase mode', async () => {
    mode.isSupabaseMode = true
    expect(useAuth.getState().signInWithGoogle).toBeTypeOf('function')

    await useAuth.getState().signInWithGoogle()

    expect(authMocks.signInWithGoogle).toHaveBeenCalledWith(
      supabaseAuthClient,
      `${window.location.origin}/dashboard`,
    )
  })
})

describe('Google sign-in button', () => {
  it('exposes a primary Google button with its auth method in Supabase mode', () => {
    mode.isSupabaseMode = true

    renderAuth()

    const button = screen.getByRole('button', { name: 'Sign in with Google' })
    expect(button).toBeEnabled()
    expect(button).toHaveAttribute('data-auth-method', 'google')
    expect(button).toHaveClass('bg-accent')
    expect(button).toHaveClass('text-text')
  })

  it('disables the Google button and links to help in local mode', () => {
    renderAuth()

    const button = screen.getByRole('button', { name: 'Sign in with Google' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('data-auth-method', 'google')
    expect(button).toHaveAttribute('aria-describedby', 'google-signin-help')
    expect(screen.getByText(/Google sign-in requires Supabase mode/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /learn more/i })).toHaveAttribute('href', '/help')
  })
})
