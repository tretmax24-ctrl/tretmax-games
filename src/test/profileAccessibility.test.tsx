import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/app/App'
import { repository } from '@/data'
import { players as playerFixtures } from '@/data/fixtures/players'
import { ProfilePage } from '@/pages/ProfilePage'
import { useAuth } from '@/store/useAuth'

function wrap(children: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
}

async function openEditor() {
  render(wrap(<ProfilePage />))
  fireEvent.click(await screen.findByRole('button', { name: /Edit profile/i }))
  return screen.getByRole('dialog')
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(repository, 'getPlayer').mockResolvedValue(playerFixtures[0])
  vi.spyOn(repository, 'getTournaments').mockResolvedValue([])
  useAuth.setState({ playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'KampalaKid' })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
})

describe('ProfilePage edit dialog', () => {
  it('exposes a named modal dialog with a labelled close button', async () => {
    const dialog = await openEditor()

    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleName('Edit profile')
    expect(dialog).toHaveClass('overflow-y-auto')
    const heading = within(dialog).getByRole('heading', { name: 'Edit profile' })
    expect(dialog).toHaveAttribute('aria-labelledby', heading.id)
    expect(within(dialog).getByRole('button', { name: 'Close edit profile' })).toBeInTheDocument()
  })

  it('closes the dialog when Escape is pressed', async () => {
    await openEditor()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('moves initial focus into the dialog when it opens', async () => {
    const dialog = await openEditor()

    expect(dialog.contains(document.activeElement)).toBe(true)
  })

  it('keeps Tab and Shift+Tab within the dialog while it is open', async () => {
    const dialog = await openEditor()
    const closeButton = within(dialog).getByRole('button', { name: 'Close edit profile' })
    const cancelButton = within(dialog).getByRole('button', { name: 'Cancel' })

    cancelButton.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(closeButton)

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(cancelButton)
  })

  it('restores focus to the Edit profile trigger when the dialog closes', async () => {
    render(wrap(<ProfilePage />))
    const trigger = await screen.findByRole('button', { name: /Edit profile/i })
    fireEvent.click(trigger)
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(document.activeElement).toBe(trigger)
  })

  it('keeps every profile field and the save action inside the dialog', async () => {
    const dialog = await openEditor()

    expect(within(dialog).getByLabelText('Handle')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Display name')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('City')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Bio')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: /Save changes/i })).toBeInTheDocument()
  })
})

describe('Help quick-link hash scrolling', () => {
  const originalScrollIntoView = Element.prototype.scrollIntoView
  const topicId = 'help-topic-tournaments-check-in'

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView
    window.history.pushState({}, '', '/')
  })

  it('scrolls a help topic into view when its hash quick link is followed', async () => {
    window.history.pushState({}, '', '/help')
    render(<App />)

    const link = await screen.findByRole('link', { name: 'Tournament check-in help' })
    const target = document.getElementById(topicId)
    expect(target).not.toBeNull()

    vi.mocked(window.scrollTo).mockClear()
    fireEvent.click(link)

    await waitFor(() => expect(target?.scrollIntoView).toHaveBeenCalled())
  })

  it('keeps scrolling to the top when only the pathname changes', async () => {
    window.history.pushState({}, '', '/')
    render(<App />)

    await screen.findByRole('heading', { level: 1 })
    vi.mocked(window.scrollTo).mockClear()

    fireEvent.click(screen.getAllByRole('link', { name: 'Games' })[0])

    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' }))
  })
})
