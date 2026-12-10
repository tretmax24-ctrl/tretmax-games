import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { players as playerFixtures } from '@/data/fixtures/players'
import { Avatar } from '@/components/ui/primitives'
import { ProfilePage } from '@/pages/ProfilePage'
import { useAuth } from '@/store/useAuth'

const readProfilePicture = vi.hoisted(() => vi.fn())
vi.mock('@/lib/profilePicture', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/profilePicture')>()
  return { ...actual, readProfilePicture }
})

const DATA_URL = 'data:image/jpeg;base64,/9j/AAAA'

function wrap(children: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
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
  useAuth.setState({ playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'KampalaKid' })
  vi.spyOn(repository, 'getTournaments').mockResolvedValue([])
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetAllMocks()
  localStorage.clear()
})

describe('Avatar', () => {
  it('renders a picture when present and keeps initials as the fallback', () => {
    const { container, rerender } = render(<Avatar name="Kampala Kid" avatarUrl={DATA_URL} />)

    expect(container.querySelector('[data-profile-picture]')).toHaveAttribute('src', DATA_URL)
    expect(container.querySelector('[aria-label="Kampala Kid"]')).toBeInTheDocument()

    rerender(<Avatar name="Kampala Kid" />)
    expect(container.querySelector('[data-profile-picture]')).toBeNull()
    expect(container).toHaveTextContent('KK')
  })
})

describe('ProfilePage picture editor', () => {
  it('crops a chosen file, saves it through the repository and displays it', async () => {
    let stored = { ...playerFixtures[0] }
    vi.spyOn(repository, 'getPlayer').mockImplementation(async () => stored)
    const updatePlayer = vi.spyOn(repository, 'updatePlayer').mockImplementation(async (_id, patch) => {
      stored = { ...stored, ...patch }
      return stored
    })
    readProfilePicture.mockResolvedValue(DATA_URL)

    render(wrap(<ProfilePage />))
    fireEvent.click(await screen.findByRole('button', { name: /Edit profile/i }))
    fireEvent.change(screen.getByLabelText('Profile picture'), {
      target: { files: [new File(['image'], 'avatar.png', { type: 'image/png' })] },
    })

    await waitFor(() => expect(document.querySelector('[data-profile-picture]')).toHaveAttribute('src', DATA_URL))
    expect(readProfilePicture).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }))
    await waitFor(() => expect(updatePlayer).toHaveBeenCalledWith('p_you', expect.objectContaining({ avatarUrl: DATA_URL })))
    await waitFor(() => expect(document.querySelectorAll('[data-profile-picture]').length).toBeGreaterThan(0))
  })

  it('removes an existing picture when asked', async () => {
    let stored = { ...playerFixtures[0], avatarUrl: DATA_URL }
    vi.spyOn(repository, 'getPlayer').mockImplementation(async () => stored)
    const updatePlayer = vi.spyOn(repository, 'updatePlayer').mockImplementation(async (_id, patch) => {
      stored = { ...stored, ...patch }
      return stored
    })

    render(wrap(<ProfilePage />))
    fireEvent.click(await screen.findByRole('button', { name: /Edit profile/i }))
    fireEvent.click(screen.getByRole('button', { name: /Remove picture/i }))
    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }))

    await waitFor(() => expect(updatePlayer).toHaveBeenCalledWith('p_you', expect.objectContaining({ avatarUrl: '' })))
    await waitFor(() => expect(document.querySelector('[data-profile-picture]')).toBeNull())
  })
})
