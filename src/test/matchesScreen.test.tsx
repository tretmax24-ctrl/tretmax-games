import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { repository } from '@/data'
import { MatchesScreen } from '@/pages/admin/MatchesScreen'
import { TournamentDetailPage } from '@/pages/TournamentsPage'
import { useAuth } from '@/store/useAuth'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

function renderBracket() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/tournaments/t_kraken?tab=bracket']}>
        <Routes>
          <Route path="/tournaments/:tournamentId" element={<TournamentDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function renderMatchesScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MatchesScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({ playerId: 'p_you', email: null, role: 'player', handle: null, demoRole: 'owner' })
})

describe('generated matchups in the public bracket', () => {
  it('prefers generated matches and shows verified lifecycle state to visitors', async () => {
    useAuth.setState({ playerId: null, demoRole: 'visitor' })
    await repository.generateMatches('t_kraken')
    const matches = await repository.getMatches('t_kraken')
    const match = matches.find((item) => item.a && item.b && item.status === 'scheduled')!
    await repository.checkInMatch(match.id, match.a!.id)
    await repository.checkInMatch(match.id, match.b!.id)
    await repository.startMatch(match.id)
    await repository.submitMatchResult(match.id, {
      scoreA: 2,
      scoreB: 1,
      evidence: 'scoreboard.png',
      submittedBy: match.a!.id,
    })

    renderBracket()

    await waitFor(() => expect(screen.getByText(/Result submitted/i)).toBeInTheDocument())
    expect(screen.getAllByText(new RegExp(match.a!.label)).length).toBeGreaterThan(0)
    expect(screen.queryByText('Bracket not generated')).toBeNull()
    expect(screen.queryByText(/Evidence:/)).toBeNull()
    expect(screen.queryByText(/2\s*:\s*1/)).toBeNull()
  })
})

describe('admin match operations', () => {
  it('runs generate → check-in → submit → referee approval and advances the bracket', async () => {
    renderMatchesScreen()

    const generateButton = screen.getByRole('button', { name: 'Generate bracket' })
    await waitFor(() => expect(generateButton).toBeEnabled(), { timeout: 6000 })
    fireEvent.click(generateButton)
    await waitFor(() => expect(document.querySelectorAll('[data-match-id]').length).toBeGreaterThan(0), { timeout: 6000 })

    const stored = await repository.getMatches('t_kraken')
    const match = stored.find((item) => item.a && item.b && item.status === 'scheduled')!
    const card = document.querySelector(`[data-match-id="${match.id}"]`) as HTMLElement
    const withinCard = within(card)

    fireEvent.click(withinCard.getByRole('button', { name: `Check in ${match.a!.label}` }))
    await waitFor(() => expect(withinCard.queryByRole('button', { name: `Check in ${match.a!.label}` })).toBeNull(), { timeout: 6000 })
    fireEvent.click(withinCard.getByRole('button', { name: `Check in ${match.b!.label}` }))
    await waitFor(() => expect(withinCard.getByRole('button', { name: `Start match ${match.id}` })).toBeInTheDocument(), { timeout: 6000 })
    fireEvent.click(withinCard.getByRole('button', { name: `Start match ${match.id}` }))

    await waitFor(() => expect(withinCard.getByLabelText(`Score for ${match.a!.label}`)).toBeInTheDocument(), { timeout: 6000 })
    fireEvent.change(withinCard.getByLabelText(`Score for ${match.a!.label}`), { target: { value: '2' } })
    fireEvent.change(withinCard.getByLabelText(`Score for ${match.b!.label}`), { target: { value: '1' } })
    fireEvent.change(withinCard.getByLabelText(`Result evidence for ${match.id}`), { target: { value: 'scoreboard.png' } })
    fireEvent.click(withinCard.getByRole('button', { name: 'Submit result' }))
    await waitFor(() => expect(withinCard.getByText(/result submitted/i)).toBeInTheDocument(), { timeout: 6000 })

    act(() => useAuth.setState({ demoRole: 'match_referee' }))
    await waitFor(() => expect(withinCard.getByLabelText(`Review note for ${match.id}`)).toBeInTheDocument(), { timeout: 6000 })
    fireEvent.change(withinCard.getByLabelText(`Review note for ${match.id}`), { target: { value: 'Evidence checked' } })
    fireEvent.click(withinCard.getByRole('button', { name: `Approve result for ${match.id}` }))
    await waitFor(() => expect(withinCard.getByText(/completed/i)).toBeInTheDocument(), { timeout: 6000 })

    const advanced = await repository.getMatches('t_kraken')
    const verified = advanced.find((item) => item.id === match.id)
    expect(verified?.submittedBy).toBe('p_you')
    const winnerLabel = verified && [verified.a, verified.b].find((side) => side?.id === verified.winnerId)?.label
    expect(verified?.status).toBe('completed')
    if (winnerLabel) {
      expect(advanced.some((item) => item.round > match.round && [item.a?.label, item.b?.label].includes(winnerLabel))).toBe(true)
    }
  })
})
