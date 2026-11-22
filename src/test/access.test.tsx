import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { repository } from '@/data'
import { useAccess } from '@/lib/access'
import { adminModulesFor, hasPermission, primaryRole } from '@/lib/rbac'
import { useAuth } from '@/store/useAuth'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
)

afterEach(() => {
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
})

describe('access context', () => {
  it('derives owner access from the account role', () => {
    useAuth.setState({ playerId: 'p_you', role: 'admin' })
    const { result } = renderHook(() => useAccess(), { wrapper })

    expect(primaryRole(result.current)).toBe('owner')
    expect(adminModulesFor(result.current)).toHaveLength(8)
  })

  it('derives staff permissions from repository assignments', async () => {
    await repository.setStaffAssignment({ userId: 'p_you', role: 'match_referee' })
    useAuth.setState({ playerId: 'p_you', role: 'player' })
    const { result } = renderHook(() => useAccess(), { wrapper })

    await waitFor(() => expect(hasPermission(result.current, 'admin.view')).toBe(true))
    expect(primaryRole(result.current)).toBe('match_referee')
    expect(hasPermission(result.current, 'admin.matches.referee')).toBe(true)
    expect(hasPermission(result.current, 'admin.staff.manage')).toBe(false)
    expect(adminModulesFor(result.current)).toEqual(['overview', 'matches'])
  })

  it('keeps a player without assignments out of the operations console', () => {
    useAuth.setState({ playerId: 'p_you', role: 'player' })
    const { result } = renderHook(() => useAccess(), { wrapper })

    expect(hasPermission(result.current, 'admin.view')).toBe(false)
    expect(adminModulesFor(result.current)).toEqual([])
  })
})
