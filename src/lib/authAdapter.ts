import { supabase } from '@/lib/supabase'
import type { StaffRole } from '@/lib/rbac'

export type AuthRole = 'player' | 'admin' | 'owner'

export interface AuthUser {
  id: string
  email?: string | null
}

export interface AuthProfile {
  playerId: string | null
  email: string | null
  role: AuthRole
  handle: string | null
  /** Reserved for server-provided staff hints; assignments remain authoritative. */
  staffRole: StaffRole | null
}

export interface SignUpResult {
  profile: AuthProfile
  needsConfirmation: boolean
}

interface QueryError {
  message: string
  name?: string
}

interface SingleResult<T> {
  data: T | null
  error: QueryError | null
}

type Row = Record<string, any>

interface AuthSelectBuilder {
  select(columns?: string): AuthSelectBuilder
  eq(column: string, value: unknown): { maybeSingle(): PromiseLike<SingleResult<Row>> }
  maybeSingle(): PromiseLike<SingleResult<Row>>
}

interface AuthResponse {
  data: { user: AuthUser | null; session: unknown }
  error: QueryError | null
}

export interface AuthClient {
  from(table: string): AuthSelectBuilder
  auth: {
    signInWithPassword(input: { email: string; password: string }): PromiseLike<AuthResponse>
    signUp(input: {
      email: string
      password: string
      options?: { data?: Record<string, unknown> }
    }): PromiseLike<AuthResponse>
    updateUser(input: { email?: string; password?: string }): PromiseLike<{ error: QueryError | null }>
    signOut(input?: { scope?: 'global' | 'others' | 'local' }): PromiseLike<{ error: QueryError | null }>
    getUser(): PromiseLike<{ data: { user: AuthUser | null }; error: QueryError | null }>
    onAuthStateChange(
      callback: (event: string, session: { user: AuthUser } | null) => void,
    ): { data: { subscription: { unsubscribe(): void } } }
  }
}

const throwIfError = (error: QueryError | null) => {
  if (error) throw new Error(error.message)
}

const NO_PLAYER_PROFILE_MESSAGE =
  'This account has no player profile. Ask an administrator to restore it before signing in.'

const toRole = (value: unknown): AuthRole =>
  value === 'admin' || value === 'owner' ? value : 'player'

export async function loadAuthProfile(client: AuthClient, user: AuthUser): Promise<AuthProfile> {
  const [profileResult, roleResult] = await Promise.all([
    client.from('profiles').select('player_id, display_name, email').eq('user_id', user.id).maybeSingle(),
    client.from('user_roles').select('role').eq('user_id', user.id).maybeSingle(),
  ])

  throwIfError(profileResult.error)
  throwIfError(roleResult.error)

  const profile = profileResult.data
  if (!profile?.player_id) throw new Error(NO_PLAYER_PROFILE_MESSAGE)

  return {
    playerId: profile.player_id,
    email: user.email ?? profile?.email ?? null,
    role: toRole(roleResult.data?.role),
    handle: profile?.display_name ?? null,
    staffRole: null,
  }
}

export async function signInWithPassword(
  client: AuthClient,
  email: string,
  password: string,
): Promise<AuthProfile> {
  const result = await client.auth.signInWithPassword({ email, password })
  throwIfError(result.error)
  if (!result.data.user) throw new Error('Supabase did not return a user')
  return loadAuthProfile(client, result.data.user)
}

interface OAuthAuthClient extends AuthClient {
  auth: AuthClient['auth'] & {
    signInWithOAuth(input: {
      provider: 'google'
      options: { redirectTo: string }
    }): PromiseLike<{ error: QueryError | null }>
  }
}

export async function signInWithGoogle(client: AuthClient, redirectTo: string): Promise<void> {
  const result = await (client as OAuthAuthClient).auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo },
  })
  throwIfError(result.error)
}

export async function signUpWithPassword(
  client: AuthClient,
  email: string,
  password: string,
  handle?: string,
): Promise<SignUpResult> {
  const result = await client.auth.signUp({
    email,
    password,
    ...(handle ? { options: { data: { handle } } } : {}),
  })
  throwIfError(result.error)
  if (!result.data.user) throw new Error('Supabase did not return a user')

  if (result.data.session) {
    return { profile: await loadAuthProfile(client, result.data.user), needsConfirmation: false }
  }

  return {
    profile: {
      playerId: null,
      email: userEmail(result.data.user, email),
      role: 'player',
      handle: handle ?? email.split('@')[0],
      staffRole: null,
    },
    needsConfirmation: true,
  }
}

const userEmail = (user: AuthUser, fallback: string): string => user.email ?? fallback

export async function signOut(client: AuthClient): Promise<void> {
  const result = await client.auth.signOut()
  throwIfError(result.error)
}

export async function changeEmail(client: AuthClient, email: string): Promise<void> {
  const result = await client.auth.updateUser({ email })
  throwIfError(result.error)
}

export async function changePassword(client: AuthClient, password: string): Promise<void> {
  const result = await client.auth.updateUser({ password })
  throwIfError(result.error)
}

export async function signOutOtherDevices(client: AuthClient): Promise<void> {
  const result = await client.auth.signOut({ scope: 'others' })
  throwIfError(result.error)
}

export const supabaseAuthClient = supabase as unknown as AuthClient
