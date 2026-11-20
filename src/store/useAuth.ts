import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { demoPlayerId } from '@/data/mockRepository'

type DemoRole = 'player' | 'admin'

interface AuthState {
  playerId: string | null
  email: string | null
  role: DemoRole
  handle: string | null
  signIn: (email: string, handle?: string) => void
  /** Local demo only: flips the role flag so the admin screens can be explored. */
  signInAsDemoAdmin: () => void
  switchRole: (role: DemoRole) => void
  signOut: () => void
  updateHandle: (handle: string) => void
}

/**
 * Demo-only auth. This is intentionally a local session with no server trust.
 * The `role` flag is a UI convenience for exploring the admin screens — it is
 * NOT authorization. A production build replaces this with Supabase Auth +
 * server-side RBAC (including the protected Owner role).
 */
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      playerId: null,
      email: null,
      role: 'player',
      handle: null,
      signIn: (email, handle) =>
        set({ playerId: demoPlayerId, email, handle: handle ?? email.split('@')[0], role: 'player' }),
      signInAsDemoAdmin: () =>
        set({
          playerId: demoPlayerId,
          email: 'admin@tretmax.demo',
          handle: 'DemoAdmin',
          role: 'admin',
        }),
      switchRole: (role) => set({ role }),
      signOut: () => set({ playerId: null, email: null, handle: null, role: 'player' }),
      updateHandle: (handle) => set({ handle }),
    }),
    { name: 'tretmax:auth:v1' },
  ),
)
