import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import { players as playerFixtures } from '@/data/fixtures/players'
import { SettingsPage } from '@/pages/SettingsPage'
import { useAuth } from '@/store/useAuth'
import type { VerificationRequest } from '@/types'

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

const wrap = (client = newClient()) => (
  <QueryClientProvider client={client}>
    <MemoryRouter initialEntries={['/settings']}>
      <Routes>
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/" element={<p>Signed out home</p>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>
)

const player = {
  ...playerFixtures[0],
  gameIds: [{ gameId: 'codm' as const, identifier: 'UID 88120473' }],
  socialLinks: [{ label: 'Stream', url: 'https://example.com/you' }],
}

const pendingRequest: VerificationRequest = {
  id: 'vr_1',
  playerId: 'p_you',
  proofNote: 'Student ID ref STD-42',
  status: 'pending',
  submittedAt: '2026-11-20T10:00:00.000Z',
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({
    playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'KampalaKid',
    signOut: vi.fn(async () => {}),
  })
  vi.spyOn(repository, 'getPlayer').mockResolvedValue(player)
  vi.spyOn(repository, 'getVerificationRequests').mockResolvedValue([])
  vi.spyOn(repository, 'getTeams').mockResolvedValue([])
  vi.spyOn(repository, 'getGames').mockResolvedValue([])
  vi.spyOn(repository, 'updatePlayer').mockResolvedValue(player)
  vi.spyOn(repository, 'submitVerificationRequest').mockResolvedValue(pendingRequest)
  vi.spyOn(repository, 'exportOwnData').mockResolvedValue('exported')
  vi.spyOn(repository, 'requestAccountDeletion').mockResolvedValue(undefined)
})

afterEach(() => vi.restoreAllMocks())

describe('settings page', () => {
  it('renders all five sections with labelled controls', async () => {
    render(wrap())

    for (const heading of [
      'Account', 'Profile visibility', 'Game IDs & social links', 'Verification', 'Data rights',
    ]) {
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
    }
    expect(screen.getByLabelText('Who can see my profile')).toBeInTheDocument()
    expect(screen.getByLabelText('Hide my stats')).toBeInTheDocument()
    expect(screen.getByLabelText('Hide me from search')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save privacy settings' })).toBeInTheDocument()
    expect(screen.getByLabelText('Proof reference')).toBeInTheDocument()
    expect(screen.getByLabelText('Type DELETE to confirm')).toBeInTheDocument()
    expect(screen.getByText(gameById.codm.playerIdLabel)).toBeInTheDocument()
  })

  it('hides credential controls in local mode with the exact note', async () => {
    render(wrap())

    expect(await screen.findByText(
      'No password is stored in the local workspace. Use Supabase mode to change credentials.',
    )).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change email' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change password' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign out other devices' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
  })

  it('saves privacy settings through the repository with a live status', async () => {
    render(wrap())
    const select = await screen.findByLabelText('Who can see my profile')

    fireEvent.change(select, { target: { value: 'private' } })
    fireEvent.click(screen.getByLabelText('Hide my stats'))
    fireEvent.click(screen.getByRole('button', { name: 'Save privacy settings' }))

    await waitFor(() => expect(repository.updatePlayer).toHaveBeenCalledWith('p_you', expect.objectContaining({
      privacy: { profileVisibility: 'private', hideStats: true, hideFromSearch: false },
    })))
    expect(screen.getByRole('status')).toHaveTextContent('Privacy settings saved')
  })

  it('submits a verification request and disables the button while pending', async () => {
    vi.spyOn(repository, 'getVerificationRequests').mockResolvedValue([pendingRequest])
    const client = newClient()
    render(wrap(client))

    const button = await screen.findByRole('button', { name: 'Submit verification request' })
    expect(button).toBeDisabled()
    expect(screen.getByText('A verification request is already pending')).toBeInTheDocument()

    vi.mocked(repository.getVerificationRequests).mockResolvedValue([])
    await client.invalidateQueries()
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.change(screen.getByLabelText('Proof reference'), { target: { value: 'Student ID STD-42' } })
    fireEvent.click(button)

    await waitFor(() => expect(repository.submitVerificationRequest)
      .toHaveBeenCalledWith('p_you', 'Student ID STD-42'))
  })

  it('uses only the signed-in player\'s verification status and review note', async () => {
    const ownRequest: VerificationRequest = {
      id: 'vr_own',
      playerId: 'p_you',
      proofNote: 'My own reference',
      status: 'approved',
      submittedAt: '2026-11-19T10:00:00.000Z',
      reviewedAt: '2026-11-20T10:00:00.000Z',
      reviewNote: 'My proof was accepted',
      reviewerId: 'p_owner',
    }
    const otherRequest: VerificationRequest = {
      id: 'vr_other',
      playerId: 'p_2',
      proofNote: 'Another player reference',
      status: 'pending',
      submittedAt: '2026-11-21T10:00:00.000Z',
    }
    vi.mocked(repository.getVerificationRequests).mockResolvedValue([otherRequest, ownRequest])
    render(wrap())

    expect(await screen.findByText('My proof was accepted')).toBeInTheDocument()
    expect(screen.getByText('approved')).toBeInTheDocument()
    expect(screen.queryByText('Another player reference')).not.toBeInTheDocument()
    expect(screen.queryByText('A verification request is already pending')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit verification request' })).toBeEnabled()
  })

  it('shows no request when only another player has a pending request', async () => {
    vi.mocked(repository.getVerificationRequests).mockResolvedValue([{
      ...pendingRequest,
      id: 'vr_other_only',
      playerId: 'p_2',
      proofNote: 'Another player proof',
    }])
    render(wrap())

    expect(await screen.findByText('Not submitted')).toBeInTheDocument()
    expect(screen.queryByText('A verification request is already pending')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit verification request' })).toBeEnabled()
  })

  it('downloads JSON and CSV exports with the documented filenames', async () => {
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:tretmax')
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(wrap())

    fireEvent.click(await screen.findByRole('button', { name: 'Export my data (JSON)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Export my data (CSV)' }))

    await waitFor(() => expect(repository.exportOwnData).toHaveBeenCalledWith('p_you', 'json'))
    expect(repository.exportOwnData).toHaveBeenCalledWith('p_you', 'csv')
    expect(createObjectURL).toHaveBeenCalledTimes(2)
    expect(anchorClick.mock.instances.map((anchor) => (anchor as HTMLAnchorElement).download)).toEqual([
      'tretmax-my-data.json', 'tretmax-my-data.csv',
    ])
  })

  it('requires typed confirmation and a native confirm before deleting the account', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(wrap())
    const input = await screen.findByLabelText('Type DELETE to confirm')

    fireEvent.change(input, { target: { value: 'DELETE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
    expect(repository.requestAccountDeletion).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))

    await waitFor(() => expect(repository.requestAccountDeletion).toHaveBeenCalledWith('p_you', 'DELETE'))
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(useAuth.getState().signOut).toHaveBeenCalledOnce()
    expect(await screen.findByText('Signed out home')).toBeInTheDocument()
  })

  it('shows a polite live region for action feedback', async () => {
    render(wrap())

    expect(await screen.findByRole('status')).toHaveAttribute('aria-live', 'polite')
  })
})
