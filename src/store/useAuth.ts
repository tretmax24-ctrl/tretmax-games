import { create } from 'zustand'
import { isSupabaseMode } from '@/data'
import { currentPlayerId } from '@/data/fixtures/players'
import {
  loadAuthProfile,
  signInWithPassword,
  signOut as supabaseSignOut,
  signUpWithPassword,
  supabaseAuthClient,
  type AuthProfile,
  type AuthRole,
} from '@/lib/authAdapter'
import type { RoleCategory } from '@/lib/rbac'

const DEMO_KEY = 'tretmax:auth:v1'
const ROLE_CATEGORIES: RoleCategory[] = [
  'owner', 'tournament_manager', 'match_referee', 'finance_officer', 'team_captain', 'player', 'visitor',
]

interface PersistedAuth {
  playerId: string | null
  email: string | null
  role: AuthRole
  handle: string | null
  /** Mock-only role preview. Never affects server authorization. */
  demoRole: RoleCategory
}

const emptyAuth: PersistedAuth = {
  playerId: null,
  email: null,
  role: 'player',
  handle: null,
  demoRole: 'visitor',
}

const readDemoAuth = (): PersistedAuth => {
  if (typeof localStorage === 'undefined') return { ...emptyAuth }
  try {
    const raw = localStorage.getItem(DEMO_KEY)
    if (!raw) return { ...emptyAuth }
    const parsed = JSON.parse(raw) as Partial<PersistedAuth> & { state?: Partial<PersistedAuth> }
    // The original store used zustand persist, which wraps the payload in
    // `{ state, version }`. Accept both shapes so upgrading does not sign users
    // out of the default mock mode.
    const data = parsed.state && typeof parsed.state === 'object' ? parsed.state : parsed
    const role = data.role === 'admin' || data.role === 'owner' ? data.role : 'player'
    const demoRole = ROLE_CATEGORIES.includes(data.demoRole as RoleCategory)
      ? data.demoRole as RoleCategory
      : role === 'player' ? 'player' : 'owner'
    return {
      playerId: data.playerId ?? null,
      email: data.email ?? null,
      role,
      handle: data.handle ?? null,
      demoRole: data.playerId ? demoRole : 'visitor',
    }
  } catch {
    return { ...emptyAuth }
  }
}

const saveDemoAuth = (state: PersistedAuth) => {
  if (isSupabaseMode || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(state))
  } catch {
    // Storage unavailable — the demo session still works in memory.
  }
}

const toPersisted = (state: PersistedAuth): PersistedAuth => ({
  playerId: state.playerId,
  email: state.email,
  role: state.role,
  handle: state.handle,
  demoRole: state.demoRole,
})

interface AuthState extends PersistedAuth {
  loading: boolean
  initialized: boolean
  initialize: () => Promise<void>
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, handle?: string) => Promise<'signed-in' | 'confirm-email'>
  /** Mock mode only: flips the cosmetic role flag for the admin preview. */
  signInAsDemoAdmin: () => Promise<void>
  switchRole: (role: AuthRole) => void
  /** Mock only: preview any role category without changing server authority. */
  setDemoRole: (role: RoleCategory) => void
  signOut: () => Promise<void>
  updateHandle: (handle: string) => void
}

let listenerStarted = false

export const useAuth = create<AuthState>()((set, get) => ({
  ...(isSupabaseMode ? { ...emptyAuth } : readDemoAuth()),
  loading: isSupabaseMode,
  initialized: !isSupabaseMode,

  initialize: async () => {
    if (!isSupabaseMode || get().initialized) return
    set({ loading: true })

    // Install the listener before the first lookup: a failed getUser must not
    // leave the app unaware of later session events.
    if (!listenerStarted) {
      listenerStarted = true
      supabaseAuthClient.auth.onAuthStateChange((_event, session) => {
        if (!session?.user) {
          set({ ...emptyAuth })
          return
        }
        void loadAuthProfile(supabaseAuthClient, session.user)
          .then((next) => set({ ...next }))
          .catch(() => set({ ...emptyAuth }))
      })
    }

    try {
      const result = await supabaseAuthClient.auth.getUser()
      if (result.error) throw new Error(result.error.message)
      const user = result.data.user
      const profile: AuthProfile | null = user ? await loadAuthProfile(supabaseAuthClient, user) : null
      set({ ...(profile ?? emptyAuth), loading: false, initialized: true })
    } catch {
      // Leave `initialized` false so the guards can offer a retry instead of
      // stranding a genuinely signed-in user on the sign-in screen forever.
      set({ ...emptyAuth, loading: false })
    }
  },

  signIn: async (email, password) => {
    if (isSupabaseMode) {
      const profile = await signInWithPassword(supabaseAuthClient, email, password)
      set({ ...profile })
      return
    }

    const next: PersistedAuth = {
      playerId: currentPlayerId,
      email,
      role: 'player',
      handle: email.split('@')[0],
      demoRole: 'player',
    }
    set(next)
    saveDemoAuth(next)
  },

  signUp: async (email, password, handle) => {
    if (isSupabaseMode) {
      const result = await signUpWithPassword(supabaseAuthClient, email, password, handle)
      set({ ...result.profile })
      return result.needsConfirmation ? 'confirm-email' : 'signed-in'
    }

    const next: PersistedAuth = {
      playerId: currentPlayerId,
      email,
      role: 'player',
      handle: handle ?? email.split('@')[0],
      demoRole: 'player',
    }
    set(next)
    saveDemoAuth(next)
    return 'signed-in'
  },

  signInAsDemoAdmin: async () => {
    if (isSupabaseMode) {
      console.warn('[tretmax] Demo admin role switching is disabled in Supabase mode.')
      return
    }

    const next: PersistedAuth = {
      playerId: currentPlayerId,
      email: 'admin@tretmax.demo',
      role: 'admin',
      handle: 'DemoAdmin',
      demoRole: 'owner',
    }
    set(next)
    saveDemoAuth(next)
  },

  switchRole: (role) => {
    if (isSupabaseMode) return
    const next = toPersisted({ ...get(), role })
    set({ role })
    saveDemoAuth(next)
  },

  setDemoRole: (role) => {
    if (isSupabaseMode) {
      console.warn('[tretmax] Role preview is disabled in Supabase mode.')
      return
    }
    set({ demoRole: role })
    saveDemoAuth(toPersisted(get()))
  },

  signOut: async () => {
    try {
      if (isSupabaseMode) await supabaseSignOut(supabaseAuthClient)
    } finally {
      // Always clear local state: a network error must not leave the UI
      // claiming the user is still signed in after their session is gone.
      set({ ...emptyAuth })
      saveDemoAuth(emptyAuth)
    }
  },

  updateHandle: (handle) => {
    set({ handle })
    saveDemoAuth(toPersisted(get()))
  },
}))
