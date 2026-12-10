import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminPage } from '@/pages/admin/AdminPage'
import { StandingsPage } from '@/pages/StandingsPage'
import { loadState, saveState } from '@/data/mockRepository'
import { useAuth } from '@/store/useAuth'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

const AUTH_KEY = 'tretmax:auth:v1'

const writeState = (patch: Record<string, unknown>) => {
  const state = loadState()
  Object.assign(state, patch)
  saveState(state)
}

const renderAt = (path: string) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/*" element={<AdminPage />} />
          <Route path="/standings/:snapshotId" element={<StandingsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'admin' }))
  useAuth.setState({ playerId: 'p_you', role: 'admin' })
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) => ({
      matches: query.includes('reduced-motion'), media: query, onchange: null,
      addListener: () => {}, removeListener: () => {},
      addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }) as unknown as MediaQueryList,
  )
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('tournament operations UI', () => {
  it('opens a prefilled edit form with version, rules, eligibility, featured and conflict warning', async () => {
    // Make the stored event overlap Season 2 Championship (same game and region).
    writeState({
      tournamentPatches: {
        t_kraken: { startDate: '2026-09-13T10:00:00Z', endDate: '2026-09-15T10:00:00Z' },
      },
    })
    renderAt('/admin/tournaments')

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Volt Kraken Clash' }))

    expect(await screen.findByRole('heading', { name: 'Edit tournament' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
    expect(screen.getByText('Rules (one per line)')).toBeInTheDocument()
    expect(screen.getByText('Eligibility (one per line)')).toBeInTheDocument()
    expect(screen.getByText('Featured')).toBeInTheDocument()
    expect(screen.getByText('Expected version')).toBeInTheDocument()
    expect(screen.getByText('Capacity reduction reason')).toBeInTheDocument()
    expect(await screen.findByText(/Scheduling conflict: overlaps Season 2 Championship\. You can still save\./)).toBeInTheDocument()
    expect((screen.getByLabelText('Expected version') as HTMLInputElement).value).toBe('1')
  })

  it('hides edit-only controls on the create form', async () => {
    renderAt('/admin/tournaments')

    fireEvent.click(await screen.findByRole('button', { name: 'Create tournament' }))

    expect(await screen.findByRole('heading', { name: 'New tournament' })).toBeInTheDocument()
    expect(screen.queryByText('Featured')).not.toBeInTheDocument()
    expect(screen.queryByText('Expected version')).not.toBeInTheDocument()
    expect(screen.getByText('Require check-in before match day')).toBeInTheDocument()
  })

  it('shows a stale-version error and a reload action after the event changes', async () => {
    renderAt('/admin/tournaments')
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Volt Kraken Clash' }))
    await screen.findByRole('heading', { name: 'Edit tournament' })

    // Simulate another operator saving first.
    writeState({ tournamentPatches: { t_kraken: { version: 9 } } })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Kraken Finals Reloaded' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Tournament changed while you were editing. Reload and try again.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload event' })).toBeInTheDocument()
  })

  it('requires a capacity reduction reason before submitting a shrink', async () => {
    renderAt('/admin/tournaments')
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Volt Kraken Clash' }))
    await screen.findByRole('heading', { name: 'Edit tournament' })
    fireEvent.change(screen.getByLabelText('Max participants'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('A capacity reduction reason is required.')).toBeInTheDocument()
  })

  it('exposes add, remove, waitlist promotion, bulk check-in and CSV export controls', async () => {
    const now = '2026-11-20T10:00:00Z'
    writeState({
      registrationRecords: [
        { id: 'rr_1', tournamentId: 't_kraken', playerId: 'p_you', status: 'registered', createdAt: now, updatedAt: now },
        { id: 'rr_2', tournamentId: 't_kraken', playerId: 'p_6', status: 'registered', createdAt: now, updatedAt: now },
        { id: 'rr_3', tournamentId: 't_kraken', playerId: 'p_8', status: 'waitlisted', createdAt: now, updatedAt: now },
      ],
    })
    renderAt('/admin/registrations')

    expect(await screen.findByLabelText('Add player')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add registration' })).toBeInTheDocument()
    expect(screen.getByLabelText('Override capacity')).toBeInTheDocument()
    expect((await screen.findAllByText('Registered')).length).toBeGreaterThan(0)
    expect(screen.getByText('Waitlist')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Promote p_8' })).toBeInTheDocument()
    expect((await screen.findAllByLabelText('Removal reason')).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Remove p_6' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check in selected' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()

    fireEvent.click(await screen.findByRole('button', { name: 'Promote p_8' }))

    await waitFor(() => {
      const state = loadState()
      const promoted = state.registrationRecords.find((row: any) => row.playerId === 'p_8')
      expect(promoted?.status).toBe('registered')
      expect(promoted?.promotedAt).toBeTruthy()
      expect(promoted?.reason).toBeUndefined()
      expect(state.registrationRecords.some((row: any) => row.status === 'removed')).toBe(false)
      expect(state.notifications.some((row: any) => row.title === 'Waitlist promotion' && /p_8/.test(row.body))).toBe(true)
    })
  })

  it('offers a schedule control with a non-blocking participant conflict warning', async () => {
    const match = {
      id: 'm_1', tournamentId: 't_kraken', tournamentTitle: 'Volt Kraken Clash', gameId: 'codm',
      round: 1, position: 0,
      a: { id: 'p_you', label: 'KampalaKid', seed: 1, isTeam: false },
      b: { id: 'p_6', label: 'Nova', seed: 2, isTeam: false },
      matchType: 'solo', scheduledAt: '2026-11-23T10:00:00Z', status: 'scheduled',
    }
    writeState({
      matches: [match, {
        ...match, id: 'm_2', scheduledAt: '2026-11-23T10:30:00Z',
        a: { id: 'p_you', label: 'KampalaKid', seed: 1, isTeam: false },
      }],
    })
    renderAt('/admin/matches')

    const schedule = await screen.findByLabelText('Scheduled at for m_1')
    expect(screen.getByRole('button', { name: 'Save schedule for m_1' })).toBeInTheDocument()
    fireEvent.change(schedule, { target: { value: '2026-11-23T10:15' } })
    expect(await screen.findByText(/Scheduling conflict: KampalaKid vs Nova overlaps this time\./)).toBeInTheDocument()
  })

  it('publishes standings from the tournaments screen and exposes the snapshot link', async () => {
    renderAt('/admin/tournaments')

    fireEvent.click(await screen.findByRole('button', { name: 'Publish standings for Volt Kraken Clash' }))

    expect(await screen.findByText(/Volt Kraken Clash standings published at snap_/)).toBeInTheDocument()
    const link = await screen.findByRole('link', { name: 'View standings' })
    expect(link).toHaveAttribute('href', expect.stringMatching(/^\/standings\/snap_/))
    expect(screen.queryByRole('button', { name: 'Publish standings for Volt Kraken Clash' })).not.toBeInTheDocument()
  })

  it('renders a published snapshot read-only with export, and an explicit unknown-id state', async () => {
    const now = '2026-11-24T10:00:00Z'
    writeState({
      standingSnapshots: [{
        id: 'snap_1', tournamentId: 't_kraken', title: 'Volt Kraken Clash',
        publishedAt: now, publishedBy: 'Operations Admin', immutable: true,
        standings: [{ rank: 1, participantId: 'p_you', label: 'KampalaKid', points: 12, wins: 4, losses: 0, prize: 'UGX 500,000' }],
      }],
    })
    const view = renderAt('/standings/snap_1')

    expect(await screen.findByRole('heading', { name: 'Published standings' })).toBeInTheDocument()
    expect(screen.getByText(/Volt Kraken Clash/)).toBeInTheDocument()
    expect(screen.getByText(/· Published /)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export standings CSV' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument()

    view.unmount()
    renderAt('/standings/snap_missing')
    expect(await screen.findByText('Standings not found')).toBeInTheDocument()
  })
})
