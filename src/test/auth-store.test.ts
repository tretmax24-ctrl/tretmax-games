import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  loadAuthProfile: vi.fn(),
  signInWithPassword: vi.fn(),
  signUpWithPassword: vi.fn(),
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
  signInWithPassword: authMocks.signInWithPassword,
  signOut: authMocks.signOut,
  signUpWithPassword: authMocks.signUpWithPassword,
}))

const setSupabaseEnv = (enabled: boolean) => {
  vi.stubEnv('VITE_DATA_SOURCE', enabled ? 'supabase' : '')
  vi.stubEnv('VITE_SUPABASE_URL', enabled ? 'https://example.supabase.co' : '')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', enabled ? 'sb_publishable_test' : '')
}

const freshProfile = {
  playerId: 'p_fresh',
  email: 'fresh@tretmax.local',
  role: 'player' as const,
  handle: 'Fresh',
  staffRole: null,
}

describe('auth store', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.resetAllMocks()
    setSupabaseEnv(false)
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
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

  it('treats Supabase AuthSessionMissingError as a signed-out session', async () => {
    setSupabaseEnv(true)
    authMocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'Auth session missing!', name: 'AuthSessionMissingError' },
    })
    const { useAuth } = await import('@/store/useAuth')

    await useAuth.getState().initialize()

    expect(useAuth.getState()).toMatchObject({
      playerId: null,
      role: 'player',
      loading: false,
      initialized: true,
      authError: null,
    })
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

  it('ignores a slow getUser result that resolves after a newer sign-in', async () => {
    setSupabaseEnv(true)
    let resolveUser!: (value: { data: { user: null }; error: null }) => void
    authMocks.getUser.mockReturnValue(new Promise((resolve) => { resolveUser = resolve }))
    authMocks.signInWithPassword.mockResolvedValue(freshProfile)
    const { useAuth } = await import('@/store/useAuth')

    const initializing = useAuth.getState().initialize()
    await useAuth.getState().signIn('fresh@tretmax.local', 'password123')
    expect(useAuth.getState()).toMatchObject(freshProfile)

    resolveUser({ data: { user: null }, error: null })
    await initializing

    expect(useAuth.getState()).toMatchObject(freshProfile)
  })

  it('finishes initialization even when INITIAL_SESSION arrives during lookup', async () => {
    setSupabaseEnv(true)
    authMocks.getUser.mockResolvedValue({ data: { user: null }, error: null })
    authMocks.onAuthStateChange.mockImplementation((callback) => {
      callback('INITIAL_SESSION', null)
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    const { useAuth } = await import('@/store/useAuth')

    await useAuth.getState().initialize()

    expect(useAuth.getState().loading).toBe(false)
    expect(useAuth.getState().initialized).toBe(true)
  })

  it('commits the sign-in profile when SIGNED_IN arrives before the adapter resolves', async () => {
    setSupabaseEnv(true)
    let listener!: (event: string, session: { user: { id: string; email: string } } | null) => void
    authMocks.onAuthStateChange.mockImplementation((callback) => {
      listener = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    // The listener's own lookup stays pending; only signIn's result can
    // establish the fresh profile before the action resolves.
    authMocks.loadAuthProfile.mockReturnValue(new Promise(() => {}))
    authMocks.signInWithPassword.mockImplementation(async () => {
      listener('SIGNED_IN', { user: { id: 'fresh-user', email: 'fresh@tretmax.local' } })
      await Promise.resolve()
      return freshProfile
    })
    const { useAuth } = await import('@/store/useAuth')
    await useAuth.getState().initialize()

    await useAuth.getState().signIn('fresh@tretmax.local', 'password123')

    expect(useAuth.getState()).toMatchObject(freshProfile)
  })

  it('ignores a stale listener clear once a newer sign-in has started', async () => {
    setSupabaseEnv(true)
    authMocks.getUser.mockResolvedValue({ data: { user: null }, error: null })
    let listener!: (event: string, session: { user: { id: string; email?: string | null } } | null) => void
    authMocks.onAuthStateChange.mockImplementation((callback) => {
      listener = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    authMocks.signInWithPassword.mockResolvedValue(freshProfile)
    const { useAuth } = await import('@/store/useAuth')

    await useAuth.getState().initialize()
    listener('SIGNED_OUT', null)
    await useAuth.getState().signIn('fresh@tretmax.local', 'password123')
    await Promise.resolve()

    expect(useAuth.getState()).toMatchObject(freshProfile)
    expect(useAuth.getState().authError).toBeNull()
  })

  it('exposes the profile restoration error from a failed initial check', async () => {
    setSupabaseEnv(true)
    const message = 'This account has no player profile. Ask an administrator to restore it before signing in.'
    authMocks.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'broken@tretmax.local' } },
      error: null,
    })
    authMocks.loadAuthProfile.mockRejectedValue(new Error(message))
    const { useAuth } = await import('@/store/useAuth')

    await useAuth.getState().initialize()

    expect(useAuth.getState().authError).toBe(message)
    expect(useAuth.getState().loading).toBe(false)
    expect(useAuth.getState().initialized).toBe(false)
  })

  it('exposes the profile restoration error from a failed listener lookup', async () => {
    setSupabaseEnv(true)
    const message = 'This account has no player profile. Ask an administrator to restore it before signing in.'
    authMocks.getUser.mockResolvedValue({ data: { user: null }, error: null })
    authMocks.loadAuthProfile.mockRejectedValue(new Error(message))
    let listener!: (event: string, session: { user: { id: string; email: string } } | null) => void
    authMocks.onAuthStateChange.mockImplementation((callback) => {
      listener = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    const { useAuth } = await import('@/store/useAuth')
    await useAuth.getState().initialize()

    listener('SIGNED_IN', { user: { id: 'user-1', email: 'broken@tretmax.local' } })
    await new Promise<void>((resolve) => {
      queueMicrotask(() => queueMicrotask(() => queueMicrotask(() => queueMicrotask(resolve))))
    })

    expect(useAuth.getState().authError).toBe(message)
  })

  it('resets the role to player after a local sign-out and sign-in', async () => {
    localStorage.setItem('tretmax:auth:v1', JSON.stringify({
      playerId: 'p_you',
      email: 'owner@tretmax.local',
      role: 'owner',
      handle: 'Owner',
    }))
    const { useAuth } = await import('@/store/useAuth')
    expect(useAuth.getState().role).toBe('owner')

    await useAuth.getState().signOut()
    await useAuth.getState().signIn('operator@tretmax.local', 'password123')

    expect(useAuth.getState().role).toBe('player')
    expect(JSON.parse(localStorage.getItem('tretmax:auth:v1') ?? '{}')).toMatchObject({
      playerId: 'p_you',
      email: 'operator@tretmax.local',
      role: 'player',
    })
  })

  it('clears the query cache on sign-out', async () => {
    setSupabaseEnv(true)
    authMocks.signOut.mockResolvedValue(undefined)
    const { queryClient } = await import('@/lib/query')
    const clearSpy = vi.spyOn(queryClient, 'clear')
    const { useAuth } = await import('@/store/useAuth')

    await useAuth.getState().signOut()

    expect(clearSpy).toHaveBeenCalledOnce()
  })

  it('clears the query cache even when the remote sign-out fails', async () => {
    setSupabaseEnv(true)
    authMocks.signOut.mockRejectedValue(new Error('network'))
    const { queryClient } = await import('@/lib/query')
    const clearSpy = vi.spyOn(queryClient, 'clear')
    const { useAuth } = await import('@/store/useAuth')

    await expect(useAuth.getState().signOut()).rejects.toThrow('network')

    expect(clearSpy).toHaveBeenCalledOnce()
  })

  it('does not clear the cache when a newer sign-in supersedes sign-out', async () => {
    setSupabaseEnv(true)
    let resolveRemote!: (value: { error: null }) => void
    authMocks.signOut.mockReturnValue(new Promise((resolve) => { resolveRemote = resolve }))
    authMocks.signInWithPassword.mockResolvedValue(freshProfile)
    const { queryClient } = await import('@/lib/query')
    const clearSpy = vi.spyOn(queryClient, 'clear')
    const { useAuth } = await import('@/store/useAuth')

    const signingOut = useAuth.getState().signOut()
    await useAuth.getState().signIn('fresh@tretmax.local', 'password123')
    resolveRemote({ error: null })
    await signingOut

    expect(useAuth.getState()).toMatchObject(freshProfile)
    expect(clearSpy).not.toHaveBeenCalled()
  })
})
