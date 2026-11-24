import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockRepository } from '@/data/mockRepository'
import type { AuthRole } from '@/lib/authAdapter'
import type { Match } from '@/types'
import { AdminPage } from '@/pages/admin/AdminPage'
import { useAuth } from '@/store/useAuth'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

function LocationProbe() {
  return <span data-testid="location">{useLocation().pathname}</span>
}

function renderAdmin(path: string, role: AuthRole = 'admin') {
  useAuth.setState({ playerId: 'p_you', email: 'operator@tretmax.local', role, handle: 'Operator' })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LocationProbe />
        <Routes>
          <Route path="/admin/*" element={<AdminPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const seedState = (value: Record<string, unknown>) =>
  localStorage.setItem(STATE_KEY, JSON.stringify(value))

const seededMatch: Match = {
  id: 'm_gov',
  tournamentId: 't_kraken',
  tournamentTitle: 'Volt Kraken Clash',
  gameId: 'codm',
  round: 1,
  position: 0,
  a: { id: 'p_you', label: 'You', seed: 1, isTeam: false },
  b: { id: 'p_opponent', label: 'Opponent', seed: 2, isTeam: false },
  matchType: 'solo',
  scheduledAt: '2026-11-24T10:00:00Z',
  status: 'scheduled',
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'admin', handle: 'Operator' }))
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('reduced-motion'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  )
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:audit') })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('governance screens', () => {
  it('exports audit rows through labelled date filters and reports an empty result', async () => {
    renderAdmin('/admin/audit')
    await waitFor(() => expect(document.querySelector('[data-admin-screen="audit"]')).toBeInTheDocument())
    await screen.findAllByText('Dispute opened')

    const from = await screen.findByLabelText('From')
    const to = await screen.findByLabelText('To')
    expect(screen.getByLabelText('Filter activity by actor')).toHaveAttribute('data-admin-filter')
    expect(screen.getByLabelText('Filter activity by action')).toHaveAttribute('data-admin-filter')

    fireEvent.change(from, { target: { value: '2026-11-20' } })
    fireEvent.change(to, { target: { value: '2026-11-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() => expect(screen.getByTestId('audit-export-status')).toHaveTextContent('Export ready'))

    fireEvent.change(from, { target: { value: '2099-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Export JSON' }))
    await waitFor(() => expect(screen.getByTestId('audit-export-status')).toHaveTextContent('No entries match these filters'))
  })

  it('shows an owner-only approval queue with decisions and a gated delete action', async () => {
    const pending = await mockRepository.createApprovalRequest({
      action: 'tournament-deletion', targetRef: 't_pending', detail: 'Pending Cup', requestedBy: 'p_you',
    })
    const approved = await mockRepository.createApprovalRequest({
      action: 'tournament-deletion', targetRef: 't_approved', detail: 'Approved Cup', requestedBy: 'p_you',
    })
    const secondApproved = await mockRepository.createApprovalRequest({
      action: 'tournament-deletion', targetRef: 't_approved_2', detail: 'Second Approved Cup', requestedBy: 'p_you',
    })
    await mockRepository.decideApprovalRequest(approved.id, 'approved', 'Confirmed', 'p_owner')
    await mockRepository.decideApprovalRequest(secondApproved.id, 'approved', 'Confirmed', 'p_owner')

    renderAdmin('/admin/approvals')

    expect(await screen.findByRole('heading', { name: 'Owner approvals' })).toBeInTheDocument()
    expect(document.querySelector('[data-admin-screen="approvals"]')).toBeInTheDocument()
    expect(screen.getByLabelText('Decision note')).toBeInTheDocument()
    expect((await screen.findAllByRole('button', { name: 'Approve' })).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Reject' }).length).toBeGreaterThan(0)
    expect(screen.getAllByText(new RegExp(pending.id)).length).toBeGreaterThan(0)

    const deleteButtons = screen.getAllByRole('button', { name: 'Delete tournament' })
    expect(deleteButtons.filter((button) => button.hasAttribute('disabled'))).toHaveLength(1)
    expect(deleteButtons.filter((button) => !button.hasAttribute('disabled'))).toHaveLength(2)
    expect(screen.getAllByText('Awaiting owner approval').length).toBeGreaterThan(0)
  })

  it('redirects a non-owner away from the approvals queue', async () => {
    renderAdmin('/admin/approvals', 'player')

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/admin/overview'))
    expect(document.querySelector('[data-admin-screen="approvals"]')).toBeNull()
  })

  it('shows expiry on staff rows and requests owner approval from the staff screen', async () => {
    await mockRepository.setStaffAssignment({
      userId: 'p_temp', role: 'match_referee', expiresAt: '2099-01-01T00:00:00.000Z',
    })

    renderAdmin('/admin/staff')

    const expiry = await screen.findByLabelText('Expires at')
    expect(expiry).toHaveAttribute('type', 'datetime-local')
    await waitFor(() => expect(screen.getByText('p_temp')).toBeInTheDocument())
    expect(screen.getAllByText(/Expires .*2099/).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Request owner approval' }))
    await waitFor(() => expect(screen.getByTestId('staff-governance-status')).toHaveTextContent(/apr_/))
    expect((await mockRepository.getApprovalRequests('pending')).some((request) => request.action === 'role-grant')).toBe(true)
  })

  it('revokes an expired staff role automatically instead of leaving a dead remove button', async () => {
    await mockRepository.setStaffAssignment({
      userId: 'p_temp', role: 'match_referee', expiresAt: '2020-01-01T00:00:00.000Z',
    })

    renderAdmin('/admin/staff')
    await waitFor(async () => {
      expect(screen.queryByText('p_temp')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Remove expired role for p_temp' })).toBeNull()
      const audit = await mockRepository.getAdminAudit()
      expect(audit.some((entry) => entry.action === 'Staff role expired')).toBe(true)
    })
  })

  it('requests tournament deletion without exposing a direct delete control', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAdmin('/admin/tournaments')
    await screen.findByLabelText('Change status for Volt Kraken Clash')

    const button = screen.getByRole('button', { name: 'Request deletion for Volt Kraken Clash' })
    expect(button).toHaveTextContent('Request deletion')
    fireEvent.click(button)

    await waitFor(() => expect(screen.getByTestId('tournament-governance-status')).toHaveTextContent(/apr_/))
    expect(confirmSpy).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Delete tournament/ })).toBeNull()
  })

  it('disables referee assignment when the selected referee is a participant', async () => {
    seedState({ matches: [seededMatch] })
    renderAdmin('/admin/matches')

    const select = await screen.findByLabelText('Referee for m_gov')
    fireEvent.change(select, { target: { value: 'p_you' } })

    await waitFor(() => expect(screen.getByText('Referee conflict: same-participant')).toBeInTheDocument())
    const assign = screen.getByRole('button', { name: 'Assign referee for m_gov' })
    expect(assign).toBeDisabled()
    expect(within(select.closest('div')!.parentElement as HTMLElement).getByText('Referee')).toBeInTheDocument()
  })
})
