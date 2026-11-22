import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { demoAccessContext, useAccess } from '@/lib/access'
import { adminModulesFor, hasPermission, primaryRole } from '@/lib/rbac'
import { useAuth } from '@/store/useAuth'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
)

afterEach(() => {
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null, demoRole: 'visitor' })
})

describe('access context', () => {
  it('synthesizes each mock role category from the preview selection', () => {
    expect(primaryRole(demoAccessContext('owner', 'p_you'))).toBe('owner')
    expect(primaryRole(demoAccessContext('tournament_manager', 'p_you'))).toBe('tournament_manager')
    expect(primaryRole(demoAccessContext('match_referee', 'p_you'))).toBe('match_referee')
    expect(primaryRole(demoAccessContext('finance_officer', 'p_you'))).toBe('finance_officer')
    expect(primaryRole(demoAccessContext('team_captain', 'p_you'))).toBe('team_captain')
    expect(primaryRole(demoAccessContext('visitor', 'p_you'))).toBe('visitor')
    expect(demoAccessContext('visitor', 'p_you').playerId).toBeNull()
  })

  it('derives permissions from the selected mock role', () => {
    useAuth.setState({ playerId: 'p_you', role: 'player', demoRole: 'match_referee' })
    const { result } = renderHook(() => useAccess(), { wrapper })

    expect(hasPermission(result.current, 'admin.view')).toBe(true)
    expect(hasPermission(result.current, 'admin.matches.referee')).toBe(true)
    expect(hasPermission(result.current, 'admin.staff.manage')).toBe(false)
    expect(adminModulesFor(result.current)).toEqual(['overview', 'matches'])
  })

  it('lets the demo admin preview switch to a player and lose admin access', async () => {
    await act(async () => {
      await useAuth.getState().signInAsDemoAdmin()
    })
    expect(adminModulesFor(demoAccessContext(useAuth.getState().demoRole, 'p_you'))).toHaveLength(8)

    act(() => useAuth.getState().setDemoRole('player'))
    const { result } = renderHook(() => useAccess(), { wrapper })
    expect(hasPermission(result.current, 'admin.view')).toBe(false)
    expect(adminModulesFor(result.current)).toEqual([])
  })
})
