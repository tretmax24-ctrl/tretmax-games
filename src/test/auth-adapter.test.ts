import { describe, expect, it, vi } from 'vitest'
import {
  loadAuthProfile,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  type AuthClient,
  type AuthUser,
} from '@/lib/authAdapter'

type Row = Record<string, any>

function fakeClient(options: {
  profile?: Row | null
  role?: Row | null
  user?: AuthUser | null
  session?: unknown
  tables?: Record<string, Row[]>
} = {}): AuthClient {
  const user: AuthUser = options.user ?? { id: 'user-1', email: 'demo@tretmax.local' }
  const tables = options.tables ?? {
    profiles: options.profile === undefined ? [{ user_id: user.id, player_id: 'p_you', display_name: 'Demo Admin', email: user.email }] : options.profile ? [options.profile] : [],
    user_roles: options.role === undefined ? [{ user_id: user.id, role: 'admin' }] : options.role ? [options.role] : [],
  }

  const builder = (table: string) => ({
    select: () => builder(table),
    eq: (_column: string, value: unknown) => ({
      maybeSingle: async () => ({
        data: (tables[table] ?? []).find((row) => Object.values(row).includes(value)) ?? null,
        error: null,
      }),
    }),
    maybeSingle: async () => ({ data: (tables[table] ?? [])[0] ?? null, error: null }),
  })

  return {
    from: (table: string) => builder(table) as unknown as ReturnType<AuthClient['from']>,
    auth: {
      signInWithPassword: vi.fn(async () => ({ data: { user, session: { access_token: 'token' } }, error: null })),
      signUp: vi.fn(async () => ({ data: { user, session: options.session ?? null }, error: null })),
      updateUser: vi.fn(async () => ({ error: null })),
      signOut: vi.fn(async (_input?: { scope?: 'global' | 'others' | 'local' }) => ({ error: null })),
      getUser: vi.fn(async () => ({ data: { user }, error: null })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  }
}

describe('Supabase auth adapter', () => {
  it('sources the role from user_roles rather than user metadata', async () => {
    const client = fakeClient({
      user: { id: 'user-1', email: 'player@tretmax.local' },
      role: { user_id: 'user-1', role: 'owner' },
      profile: { user_id: 'user-1', player_id: 'p_7', display_name: 'TheCueMaster', email: 'player@tretmax.local' },
    })

    const profile = await loadAuthProfile(client, { id: 'user-1', email: 'player@tretmax.local' })

    expect(profile).toEqual({
      playerId: 'p_7',
      email: 'player@tretmax.local',
      role: 'owner',
      handle: 'TheCueMaster',
      staffRole: null,
    })
  })

  it('rejects a profile row without a player id with an actionable message', async () => {
    const client = fakeClient({
      profile: { user_id: 'user-1', player_id: null, display_name: 'No Player', email: 'demo@tretmax.local' },
    })

    await expect(loadAuthProfile(client, { id: 'user-1', email: 'demo@tretmax.local' })).rejects.toThrow(
      'This account has no player profile. Ask an administrator to restore it before signing in.',
    )
  })

  it('signs in with the supplied password and loads the server profile', async () => {
    const client = fakeClient()

    const profile = await signInWithPassword(client, 'demo@tretmax.local', 'DemoPass123!')

    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'demo@tretmax.local',
      password: 'DemoPass123!',
    })
    expect(profile.role).toBe('admin')
    expect(profile.playerId).toBe('p_you')
  })

  it('rejects sign-in when the user has no profiles row', async () => {
    const client = fakeClient({ profile: null })

    await expect(signInWithPassword(client, 'demo@tretmax.local', 'DemoPass123!')).rejects.toThrow(
      'This account has no player profile. Ask an administrator to restore it before signing in.',
    )
  })

  it('passes the handle through sign-up metadata and reports pending confirmation', async () => {
    const client = fakeClient({ session: null })

    const result = await signUpWithPassword(client, 'new@tretmax.local', 'Pass123!', 'NewHandle')

    expect(client.auth.signUp).toHaveBeenCalledWith({
      email: 'new@tretmax.local',
      password: 'Pass123!',
      options: { data: { handle: 'NewHandle' } },
    })
    expect(result.needsConfirmation).toBe(true)
    expect(result.profile).toEqual({
      playerId: null,
      email: 'demo@tretmax.local',
      role: 'player',
      handle: 'NewHandle',
      staffRole: null,
    })
  })

  it('invalidates the Supabase session on sign-out', async () => {
    const client = fakeClient()

    await signOut(client)

    expect(client.auth.signOut).toHaveBeenCalledOnce()
  })
})
