import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { games as gameFixtures } from '@/data/fixtures/games'
import { players as playerFixtures } from '@/data/fixtures/players'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { GamesPage } from '@/pages/GamesPage'
import { LandingPage } from '@/pages/LandingPage'
import type { Tournament } from '@/types'

const testGames = gameFixtures.slice(0, 2).map((game) => ({
  ...game,
  activeTournaments: 99,
  totalPlayers: 99_999,
}))

const statuses = ['live', 'registering', 'completed'] as const
const testTournaments = tournamentFixtures.slice(0, 3).map((tournament, index) => ({
  ...tournament,
  gameId: testGames[index % testGames.length].id,
  status: statuses[index],
  registrationDeadline: '2035-01-01T18:00:00Z',
}))

const testPlayers = playerFixtures.slice(0, 4)

function renderPage(element: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  )
}

async function expectKpi(label: string, value: string) {
  await waitFor(() => {
    const metrics = document.querySelector('[data-landing-metrics]') as HTMLElement | null
    expect(metrics, 'expected the landing hero KPI strip').not.toBeNull()
    const labelNode = within(metrics!).getByText(label)
    const cell = labelNode.parentElement?.parentElement as HTMLElement
    expect(within(cell).getByText(value)).toBeInTheDocument()
  })
}

beforeEach(() => {
  localStorage.clear()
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
  vi.spyOn(repository, 'getGames').mockResolvedValue(testGames)
  vi.spyOn(repository, 'getTournaments').mockResolvedValue(testTournaments as Tournament[])
  vi.spyOn(repository, 'getPlayers').mockResolvedValue(testPlayers)
  vi.spyOn(repository, 'getLeaderboards').mockResolvedValue([])
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('repository-derived public statistics', () => {
  it('computes each game card live-event count from tournament records', async () => {
    renderPage(<GamesPage />)

    const heading = await screen.findByRole('heading', { name: testGames[0].name })
    const card = heading.closest('.panel') as HTMLElement
    expect(card).toBeTruthy()
    await waitFor(() => expect(within(card).getByText('1 live event')).toBeInTheDocument())
    expect(within(card).queryByText('99')).toBeNull()
  })

  it('computes hero KPI counts from tournaments and players instead of fixture stat fields', async () => {
    renderPage(<LandingPage />)

    await expectKpi('Live now', '1')
    await expectKpi('Registration open', '1')
    await expectKpi('Events listed', '3')
    await expectKpi('Players ranked', '4')
    expect(screen.queryByText('99,999')).toBeNull()
  })
})
