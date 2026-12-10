import { create } from 'zustand'
import { isSupabaseMode } from '@/data'
import { currentPlayerId } from '@/data/fixtures/players'
import { queryClient } from '@/lib/query'
import {
  loadAuthProfile,
  signInWithPassword,
  signInWithGoogle as supabaseSignInWithGoogle,
  signOut as supabaseSignOut,
  signUpWithPassword,
  supabaseAuthClient,
  type AuthProfile,
  type AuthRole,
} from '@/lib/authAdapter'

/** Persistence key kept stable so existing local workspaces survive upgrades. */
const WORKSPACE_KEY = 'tretmax:auth:v1'

interface PersistedAuth {
  playerId: string | null
  email: string | null
  role: AuthRole
  handle: string | null
}

const emptyAuth: PersistedAuth = {
  playerId: null,
  email: null,
  role: 'player',
  handle: null,
}

const readWorkspaceAuth = (): PersistedAuth => {
  if (typeof localStorage === 'undefined') return { ...emptyAuth }
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY)
    if (!raw) return { ...emptyAuth }
    const parsed = JSON.parse(raw) as Partial<PersistedAuth> & { state?: Partial<PersistedAuth> }
    // Older builds wrapped the payload in `{ state, version }`; accept both
    // shapes so a local workspace is not lost on upgrade.
    const data = parsed.state && typeof parsed.state === 'object' ? parsed.state : parsed
    const role = data.role === 'admin' || data.role === 'owner' ? data.role : 'player'
    return {
      playerId: data.playerId ?? null,
      email: data.email ?? null,
      role,
      handle: data.handle ?? null,
    }
  } catch {
    return { ...emptyAuth }
  }
}

const saveWorkspaceAuth = (state: PersistedAuth) => {
  if (isSupabaseMode || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(state))
  } catch {
    // Storage unavailable — the session still works for this browser tab.
  }
}

const toPersisted = (state: PersistedAuth): PersistedAuth => ({
  playerId: state.playerId,
  email: state.email,
  role: state.role,
  handle: state.handle,
})

const authErrorMessage = (caught: unknown): string =>
  caught instanceof Error ? caught.message : 'Unable to verify this session.'

interface AuthState extends PersistedAuth {
  loading: boolean
  initialized: boolean
  authError: string | null
  initialize: () => Promise<void>
  signIn: (email: string, password: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  signUp: (email: string, password: string, handle?: string) => Promise<'signed-in' | 'confirm-email'>
  signOut: () => Promise<void>
  updateHandle: (handle: string) => void
  setEmail: (email: string) => void
}

let listenerStarted = false
/** Explicit store actions; listener events must never invalidate them. */
let actionEpoch = 0
/** Auth listener events; a later event or action invalidates an earlier result. */
let listenerEpoch = 0

export const useAuth = create<AuthState>()((set, get) => ({
  ...(isSupabaseMode ? { ...emptyAuth } : readWorkspaceAuth()),
  loading: isSupabaseMode,
  initialized: !isSupabaseMode,
  authError: null,

  initialize: async () => {
    const epoch = ++actionEpoch
    set({ authError: null })
    if (!isSupabaseMode || get().initialized) return
    set({ loading: true })

    // Install the listener before the first lookup: a failed getUser must not
    // leave the app unaware of later session events.
    if (!listenerStarted) {
      listenerStarted = true
      supabaseAuthClient.auth.onAuthStateChange((_event, session) => {
        const eventActionEpoch = actionEpoch
        const eventListenerSeq = ++listenerEpoch
        const isCurrent = () => eventActionEpoch === actionEpoch && eventListenerSeq === listenerEpoch
        // Apply listener work on the next microtask so a sign-in or sign-out
        // started in the same turn can invalidate this result.
        queueMicrotask(() => {
          if (!isCurrent()) return
          if (!session?.user) {
            set({ ...emptyAuth })
            return
          }
          void loadAuthProfile(supabaseAuthClient, session.user)
            .then((next) => {
              if (isCurrent()) set({ ...next })
            })
            .catch((caught: unknown) => {
              if (isCurrent()) set({ ...emptyAuth, authError: authErrorMessage(caught) })
            })
        })
      })
    }

    try {
      const result = await supabaseAuthClient.auth.getUser()
      if (result.error?.name === 'AuthSessionMissingError') {
        if (epoch === actionEpoch) set({ ...emptyAuth, loading: false, initialized: true })
        return
      }
      if (result.error) throw new Error(result.error.message)
      const user = result.data.user
      const profile: AuthProfile | null = user ? await loadAuthProfile(supabaseAuthClient, user) : null
      if (epoch !== actionEpoch) return
      set({ ...(profile ?? emptyAuth), loading: false, initialized: true })
    } catch (caught: unknown) {
      // Leave `initialized` false so the guards can offer a retry instead of
      // stranding a genuinely signed-in user on the sign-in screen forever.
      if (epoch !== actionEpoch) return
      set({ ...emptyAuth, loading: false, authError: authErrorMessage(caught) })
    }
  },

  signIn: async (email, password) => {
    const epoch = ++actionEpoch
    set({ authError: null })
    if (isSupabaseMode) {
      const profile = await signInWithPassword(supabaseAuthClient, email, password)
      if (epoch === actionEpoch) set({ ...profile })
      return
    }

    const next: PersistedAuth = {
      playerId: currentPlayerId,
      email,
      role: 'player',
      handle: email.split('@')[0],
    }
    if (epoch === actionEpoch) {
      set(next)
      saveWorkspaceAuth(next)
    }
  },

  signInWithGoogle: async () => {
    const epoch = ++actionEpoch
    set({ authError: null })
    if (!isSupabaseMode) {
      set({ authError: 'Google sign-in requires Supabase mode.' })
      return
    }
    await supabaseSignInWithGoogle(
      supabaseAuthClient,
      `${window.location.origin}${import.meta.env.BASE_URL}dashboard`,
    )
    if (epoch !== actionEpoch) return
  },

  signUp: async (email, password, handle) => {
    const epoch = ++actionEpoch
    set({ authError: null })
    if (isSupabaseMode) {
      const result = await signUpWithPassword(supabaseAuthClient, email, password, handle)
      if (epoch === actionEpoch) set({ ...result.profile })
      return result.needsConfirmation ? 'confirm-email' : 'signed-in'
    }

    const next: PersistedAuth = {
      playerId: currentPlayerId,
      email,
      role: 'player',
      handle: handle ?? email.split('@')[0],
    }
    if (epoch === actionEpoch) {
      set(next)
      saveWorkspaceAuth(next)
    }
    return 'signed-in'
  },

  signOut: async () => {
    const epoch = ++actionEpoch
    set({ authError: null })
    try {
      if (isSupabaseMode) await supabaseSignOut(supabaseAuthClient)
    } finally {
      // Always clear local state: a network error must not leave the UI
      // claiming the user is still signed in after their session is gone.
      if (epoch === actionEpoch) {
        set({ ...emptyAuth })
        saveWorkspaceAuth(emptyAuth)
        // A different account must not inherit cached account-scoped queries.
        queryClient.clear()
      }
    }
  },

  updateHandle: (handle) => {
    set({ handle })
    saveWorkspaceAuth(toPersisted(get()))
  },

  /** Credentials are never persisted; only the current email is mirrored. */
  setEmail: (email) => {
    set({ email })
    saveWorkspaceAuth(toPersisted(get()))
  },
}))
