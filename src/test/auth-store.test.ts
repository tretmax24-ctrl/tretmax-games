import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  loadAuthProfile: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('@/lib/authAdapter', () => ({
  supabaseAuthClient: {
    auth: {
      getUser: authMocks.getUser,
      onAuthStateChange: authMocks.onAuthStateChange,
    },
  },
  loadAuthProfile: authMocks.loadAuthProfile,
  signInWithPassword: vi.fn(),
  signOut: authMocks.signOut,
  signUpWithPassword: vi.fn(),
}))

const setSupabaseEnv = (enabled: boolean) => {
  vi.stubEnv('VITE_DATA_SOURCE', enabled ? 'supabase' : '')
  vi.stubEnv('VITE_SUPABASE_URL', enabled ? 'https://example.supabase.co' : '')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', enabled ? 'sb_publishable_test' : '')
}

describe('auth store role enforcement', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    setSupabaseEnv(false)
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('keeps the local role switch in mock mode', async () => {
    const { useAuth } = await import('@/store/useAuth')

    useAuth.getState().switchRole('admin')

    expect(useAuth.getState().role).toBe('admin')
  })

  it('previews any role category in mock mode and persists it', async () => {
    const { useAuth } = await import('@/store/useAuth')

    useAuth.getState().setDemoRole('finance_officer')

    expect(useAuth.getState().demoRole).toBe('finance_officer')
    expect(JSON.parse(localStorage.getItem('tretmax:auth:v1') ?? '{}')).toMatchObject({
      demoRole: 'finance_officer',
    })
  })

  it('reads sessions persisted by the previous zustand store shape', async () => {
    localStorage.setItem('tretmax:auth:v1', JSON.stringify({
      state: {
        playerId: 'p_you',
        email: 'admin@tretmax.demo',
        role: 'admin',
        handle: 'DemoAdmin',
      },
      version: 0,
    }))

    const { useAuth } = await import('@/store/useAuth')

    expect(useAuth.getState()).toMatchObject({
      playerId: 'p_you',
      email: 'admin@tretmax.demo',
      role: 'admin',
      handle: 'DemoAdmin',
      demoRole: 'owner',
    })
  })

  it('starts in a loading state in Supabase mode until the session is known', async () => {
    setSupabaseEnv(true)
    const { useAuth } = await import('@/store/useAuth')

    expect(useAuth.getState().loading).toBe(true)
    expect(useAuth.getState().initialized).toBe(false)
  })

  it('installs the auth listener before the first lookup and allows retry after failure', async () => {
    setSupabaseEnv(true)
    authMocks.getUser.mockRejectedValue(new Error('offline'))
    const { useAuth } = await import('@/store/useAuth')

    await useAuth.getState().initialize()

    expect(authMocks.onAuthStateChange).toHaveBeenCalledTimes(1)
    expect(useAuth.getState().loading).toBe(false)
    expect(useAuth.getState().initialized).toBe(false)
  })

  it('clears local auth even when the remote sign-out fails', async () => {
    setSupabaseEnv(true)
    authMocks.signOut.mockRejectedValue(new Error('network'))
    const { useAuth } = await import('@/store/useAuth')
    useAuth.setState({ playerId: 'p_you', role: 'admin' })

    await expect(useAuth.getState().signOut()).rejects.toThrow('network')

    expect(useAuth.getState().playerId).toBeNull()
    expect(useAuth.getState().role).toBe('player')
  })

  it('refuses client-side role escalation in Supabase mode', async () => {
    setSupabaseEnv(true)
    const { useAuth } = await import('@/store/useAuth')
    useAuth.setState({ playerId: 'p_you', role: 'player' })

    useAuth.getState().switchRole('admin')
    await useAuth.getState().signInAsDemoAdmin()
    useAuth.getState().setDemoRole('owner')

    expect(useAuth.getState().role).toBe('player')
    expect(useAuth.getState().demoRole).toBe('visitor')
    expect(useAuth.getState().playerId).toBe('p_you')
  })
})
