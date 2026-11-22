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

describe('auth store', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    setSupabaseEnv(false)
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('signs into the local workspace and persists the session', async () => {
    const { useAuth } = await import('@/store/useAuth')

    await useAuth.getState().signIn('operator@tretmax.local', 'password123')

    expect(useAuth.getState()).toMatchObject({
      playerId: 'p_you',
      email: 'operator@tretmax.local',
      role: 'player',
      handle: 'operator',
    })
    expect(JSON.parse(localStorage.getItem('tretmax:auth:v1') ?? '{}')).toMatchObject({
      email: 'operator@tretmax.local',
      role: 'player',
    })
  })

  it('reads sessions persisted by the previous zustand store shape', async () => {
    localStorage.setItem('tretmax:auth:v1', JSON.stringify({
      state: {
        playerId: 'p_you',
        email: 'operator@tretmax.local',
        role: 'admin',
        handle: 'Operator',
      },
      version: 0,
    }))

    const { useAuth } = await import('@/store/useAuth')

    expect(useAuth.getState()).toMatchObject({
      playerId: 'p_you',
      email: 'operator@tretmax.local',
      role: 'admin',
      handle: 'Operator',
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

  it('never writes a Supabase session into the local workspace store', async () => {
    setSupabaseEnv(true)
    authMocks.signOut.mockResolvedValue(undefined)
    localStorage.setItem('tretmax:auth:v1', JSON.stringify({ playerId: 'stale' }))
    const { useAuth } = await import('@/store/useAuth')

    await useAuth.getState().signOut()

    expect(localStorage.getItem('tretmax:auth:v1')).toBe(JSON.stringify({ playerId: 'stale' }))
  })
})
