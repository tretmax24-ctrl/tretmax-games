import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { players as playerFixtures } from '@/data/fixtures/players'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { TournamentDetailPage } from '@/pages/TournamentsPage'
import { useAuth } from '@/store/useAuth'
import type { Match, MatchParticipant, Tournament, TournamentStatus } from '@/types'

const base = tournamentFixtures.find((item) => item.id === 't_kraken') ?? tournamentFixtures[0]

const participant = (id: string, label: string, seed: number): MatchParticipant => ({
  id,
  label,
  seed,
  isTeam: false,
})

const generatedMatches: Match[] = [
  {
    id: 'm_round1_a',
    tournamentId: base.id,
    tournamentTitle: base.title,
    gameId: base.gameId,
    round: 1,
    position: 0,
    a: participant('p_alpha', 'Alpha', 1),
    b: participant('p_bravo', 'Bravo', 2),
    matchType: 'solo',
    scheduledAt: base.startDate,
    status: 'result-submitted',
  },
  {
    id: 'm_round1_b',
    tournamentId: base.id,
    tournamentTitle: base.title,
    gameId: base.gameId,
    round: 1,
    position: 1,
    a: participant('p_charlie', 'Charlie', 3),
    b: participant('p_delta', 'Delta', 4),
    matchType: 'solo',
    scheduledAt: base.startDate,
    status: 'scheduled',
  },
  {
    id: 'm_round2_final',
    tournamentId: base.id,
    tournamentTitle: base.title,
    gameId: base.gameId,
    round: 2,
    position: 0,
    a: participant('p_alpha', 'Alpha', 1),
    b: participant('p_charlie', 'Charlie', 3),
    matchType: 'solo',
    scheduledAt: base.endDate,
    status: 'scheduled',
  },
]

function renderDetail(tournament: Tournament, url = `/tournaments/${tournament.id}`) {
  vi.mocked(repository.getTournament).mockResolvedValue(tournament)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/tournaments/:tournamentId" element={<TournamentDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function withStatus(status: TournamentStatus): Tournament {
  return { ...base, status }
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: 'Visitor' })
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
  vi.spyOn(repository, 'getTournament').mockImplementation(async () => base)
  vi.spyOn(repository, 'getMatches').mockResolvedValue(generatedMatches)
  vi.spyOn(repository, 'getPlayers').mockResolvedValue(playerFixtures)
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('tournament detail information architecture', () => {
  it('exposes the five semantic detail tabs', async () => {
    renderDetail(base)

    for (const name of ['Overview', 'Stages', 'Matches', 'Participants', 'Rules']) {
      await waitFor(() => expect(screen.getByRole('tab', { name })).toBeInTheDocument())
    }
  })

  it('labels tournament state in text rather than color alone', async () => {
    const checkIn = renderDetail(withStatus('check-in'))
    expect(await screen.findByText('Check-in open')).toBeInTheDocument()
    checkIn.unmount()

    const live = renderDetail(withStatus('live'))
    expect(await screen.findByText('Live')).toBeInTheDocument()
    live.unmount()

    renderDetail(withStatus('completed'))
    expect((await screen.findAllByText('Final')).length).toBeGreaterThan(0)
  })

  it('renders bracket connectors and labelled round headers under Matches', async () => {
    renderDetail(base, `/tournaments/${base.id}?tab=matches`)

    await waitFor(() => expect(screen.getByRole('img', { name: 'Bracket progression' })).toBeInTheDocument())
    expect(screen.getAllByText(/Round 1/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Round 2/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Result pending').length).toBeGreaterThan(0)
  })
})
