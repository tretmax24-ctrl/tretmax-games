import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { GameArtBackdrop, GameArtStrip } from '@/components/art/GameArt'
import { GameCard } from '@/components/cards/GameCard'
import { TournamentCard } from '@/components/cards/TournamentCard'
import { GameDetailPage } from '@/pages/GamesPage'
import { TournamentDetailPage } from '@/pages/TournamentsPage'
import { games } from '@/data/fixtures/games'
import { tournaments } from '@/data/fixtures/tournaments'

const artPaths = [
  '/games/codm.jpg',
  '/games/pubgm.jpg',
  '/games/freefire.jpg',
  '/games/fc-mobile.jpg',
  '/games/efootball.jpg',
  '/games/8ball.jpg',
  '/games/chess.jpg',
]

const codm = games.find((game) => game.id === 'codm')!
const kraken = tournaments.find((tournament) => tournament.id === 't_kraken')!

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('official art backdrops', () => {
  it('renders a decorative CODM image over a gradient fallback', () => {
    const { container } = render(<GameArtBackdrop gameId="codm" />)

    const image = container.querySelector('img[src="/games/codm.jpg"]')
    expect(image).not.toBeNull()
    expect(image).toHaveAttribute('alt', '')
    expect(image).toHaveAttribute('aria-hidden', 'true')

    const fallback = container.querySelector<HTMLElement>('[data-art-fallback]')
    expect(fallback).not.toBeNull()
    expect(fallback!.style.background).toContain('gradient')
  })

  it('renders all seven official images in the art strip', () => {
    const { container } = render(<GameArtStrip />)

    const sources = Array.from(container.querySelectorAll('img')).map((image) =>
      image.getAttribute('src'),
    )
    expect(sources).toHaveLength(7)
    expect(sources.sort()).toEqual([...artPaths].sort())
    for (const image of Array.from(container.querySelectorAll('img'))) {
      expect(image).toHaveAttribute('alt', '')
      expect(image).toHaveAttribute('aria-hidden', 'true')
    }
  })
})

describe('card art', () => {
  it('shows the official CODM art and short-name badge in GameCard', () => {
    const { container } = render(
      <MemoryRouter>
        <GameCard game={codm} />
      </MemoryRouter>,
    )

    const image = container.querySelector('img[src="/games/codm.jpg"]')
    expect(image).not.toBeNull()
    expect(image).toHaveAttribute('alt', '')
    expect(screen.getByText('CODM')).toBeInTheDocument()
  })

  it('shows the tournament game art and clamps long card copy', () => {
    const { container } = render(
      <MemoryRouter>
        <TournamentCard tournament={kraken} />
      </MemoryRouter>,
    )

    const image = container.querySelector(`img[src="/games/${kraken.gameId}.jpg"]`)
    expect(image).not.toBeNull()
    expect(image).toHaveAttribute('alt', '')

    const title = screen.getByRole('heading', { name: kraken.title })
    expect(title).toHaveClass('line-clamp-2')

    const description = screen.getByText(kraken.description)
    expect(description).toHaveClass('line-clamp-2')

    const metadata = screen.getByText(kraken.region).parentElement
    expect(metadata).toHaveClass('min-w-0')
  })
})

describe('detail hero art', () => {
  it('renders the CODM art in the game detail hero', async () => {
    const { container } = renderWithQuery(
      <MemoryRouter initialEntries={['/games/codm']}>
        <Routes>
          <Route path="/games/:gameId" element={<GameDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await screen.findByRole('heading', { name: codm.name })
    const hero = container.querySelector('section')!
    const image = hero.querySelector<HTMLImageElement>('img[src="/games/codm.jpg"]')
    expect(image).not.toBeNull()
    expect(image).toHaveAttribute('alt', '')
    expect(image).toHaveAttribute('loading', 'eager')
  })

  it('renders the matching game art in the tournament detail hero', async () => {
    const { container } = renderWithQuery(
      <MemoryRouter initialEntries={['/tournaments/t_kraken']}>
        <Routes>
          <Route path="/tournaments/:tournamentId" element={<TournamentDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await screen.findByRole('heading', { name: kraken.title })
    const hero = container.querySelector('section')!
    const image = hero.querySelector<HTMLImageElement>('img[src="/games/codm.jpg"]')
    expect(image).not.toBeNull()
    expect(image).toHaveAttribute('alt', '')
    expect(image).toHaveAttribute('loading', 'eager')
  })
})
