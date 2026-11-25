import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { players as playerFixtures } from '@/data/fixtures/players'
import { resetDemoWallet } from '@/lib/demoPayments'
import { NotificationsPage } from '@/pages/NotificationsPage'
import { ProfilePage } from '@/pages/ProfilePage'
import { SettingsPage } from '@/pages/SettingsPage'
import { WalletPage } from '@/pages/WalletPage'
import { useAuth } from '@/store/useAuth'
import type { AppNotification } from '@/types'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const readSource = (relative: string) =>
  readFileSync(path.join(repoRoot, relative), 'utf8')

const pages = {
  wallet: readSource('src/pages/WalletPage.tsx'),
  notifications: readSource('src/pages/NotificationsPage.tsx'),
  profile: readSource('src/pages/ProfilePage.tsx'),
  settings: readSource('src/pages/SettingsPage.tsx'),
}

const wrap = (ui: ReactNode) => render(
  <QueryClientProvider client={
    new QueryClient({ defaultOptions: { queries: { retry: false } } })
  }>
    {ui}
  </QueryClientProvider>,
)

function signIn(playerId: string) {
  useAuth.setState({
    playerId,
    email: `${playerId}@tretmax.local`,
    role: 'player',
    handle: playerId,
    signOut: vi.fn(async () => {}),
  })
}

beforeEach(() => {
  localStorage.clear()
  resetDemoWallet()
  signIn('p_you')
  vi.spyOn(repository, 'getNotifications').mockResolvedValue([])
  vi.spyOn(repository, 'getTeamInvitations').mockResolvedValue([])
  vi.spyOn(repository, 'getReminderPreferences').mockResolvedValue([])
  vi.spyOn(repository, 'getPlayer').mockResolvedValue(playerFixtures[0])
  vi.spyOn(repository, 'getTournaments').mockResolvedValue([])
  vi.spyOn(repository, 'getVerificationRequests').mockResolvedValue([])
})

afterEach(() => {
  resetDemoWallet()
  useAuth.setState({
    playerId: null,
    email: null,
    role: 'player',
    handle: null,
  })
  localStorage.clear()
})

describe('wallet and account page redesign source guards', () => {
  it('uses token surfaces, radii and muted text on every page', () => {
    for (const [name, source] of Object.entries(pages)) {
      expect(source, `${name} needs bg-panel`).toContain('bg-panel')
      expect(source, `${name} needs border-line`).toContain('border-line')
      expect(source, `${name} needs text-muted`).toContain('text-muted')
      expect(source, `${name} needs rounded-r4`).toMatch(/rounded-r4/)
      expect(source, `${name} needs rounded-r5`).toMatch(/rounded-r5/)
    }
  })

  it('uses surface and elevated tokens where content sits above a panel', () => {
    for (const source of Object.values(pages)) {
      expect(source).toMatch(/bg-surface(?!-)/)
      expect(source).toContain('bg-elevated')
    }
  })

  it('has no legacy decoration, black/white literals or arbitrary radii', () => {
    for (const [name, source] of Object.entries(pages)) {
      expect(source, name).not.toMatch(/glass|blur-|backdrop-blur|bg-gradient|gradient-|obsidian/i)
      expect(source, name).not.toMatch(/rounded-(?:lg|xl|2xl|3xl)\b/)
      expect(source, name).not.toContain('bg-black')
      expect(source, name).not.toMatch(/text-white(?:\/\d+)?\b/)
    }
  })

  it('reserves accent for primary actions and focus rings', () => {
    for (const [name, source] of Object.entries(pages)) {
      expect(source, name).not.toMatch(/(?:text|border|bg)-accent(?:\/|\b)/)
      expect(source, name).not.toContain('tone="accent"')
      expect(source, name).not.toMatch(/accent-\[color/)
    }
  })

  it('keeps every protected hook, label and action', () => {
    for (const hook of [
      'data-demo-prize-status',
      'demo-wallet-amount',
      'data-reminder-preferences',
      'data-reminder-status',
      'data-notification-id',
      'data-role-panel',
      'data-profile-picture-editor',
      'profile-picture-input',
      'data-settings-section="privacy"',
      'data-settings-section="verification"',
      'data-settings-section="data-rights"',
    ]) {
      const owners = Object.values(pages).filter((source) => source.includes(hook))
      expect(owners.length, `missing hook ${hook}`).toBeGreaterThan(0)
    }

    for (const action of [
      'Simulate deposit',
      'Simulate withdrawal',
      'Save preferences',
      'Accept',
      'Decline',
      'Edit profile',
      'Save changes',
      'Save privacy settings',
      'Submit verification request',
      'Export my data (JSON)',
      'Export my data (CSV)',
      'Delete my account',
    ]) {
      const owners = Object.values(pages).filter((source) => source.includes(action))
      expect(owners.length, `missing action ${action}`).toBeGreaterThan(0)
    }
  })
})

describe('WalletPage restyle', () => {
  it('places the demo ledger on token panels with a labelled, focusable form', () => {
    render(<WalletPage />)

    const balance = screen.getByLabelText('Demo wallet balance')
    expect(balance).toHaveTextContent('UGX 0')
    const panel = balance.closest('.panel') as HTMLElement
    expect(panel).toHaveClass('rounded-r5', 'border-line', 'bg-panel')

    const amount = screen.getByLabelText('Amount (UGX)')
    expect(amount).toHaveClass(
      'rounded-r4', 'border-line', 'bg-elevated',
      'focus-visible:ring-2', 'focus-visible:ring-accent',
    )
    expect(amount).toHaveAccessibleDescription('Whole UGX amounts only.')

    const deposit = screen.getByRole('button', { name: 'Simulate deposit' })
    const withdrawal = screen.getByRole('button', { name: 'Simulate withdrawal' })
    expect(deposit).toHaveClass('btn-aurora')
    expect(withdrawal).toBeEnabled()
    expect(withdrawal.className).not.toMatch(/btn-aurora|bg-accent/)
    expect(screen.getByText(
      'Demo only — no money moves. No payment provider is connected.',
    )).toBeInTheDocument()
  })

  it('keeps the demo deposit and withdrawal simulation working', async () => {
    render(<WalletPage />)

    fireEvent.change(screen.getByLabelText('Amount (UGX)'), {
      target: { value: '500' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Simulate deposit' }))
    await waitFor(() => expect(
      screen.getByLabelText('Demo wallet balance'),
    ).toHaveTextContent('UGX 500'))

    fireEvent.change(screen.getByLabelText('Amount (UGX)'), {
      target: { value: '200' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Simulate withdrawal' }))
    await waitFor(() => expect(
      screen.getByLabelText('Demo wallet balance'),
    ).toHaveTextContent('UGX 300'))
    expect(screen.getByRole('status')).toHaveTextContent('Withdrawal simulated')
  })
})

describe('NotificationsPage restyle', () => {
  const notification: AppNotification = {
    id: 'n_redesign',
    type: 'match',
    title: 'Match starting soon',
    body: 'Your next match starts shortly.',
    createdAt: '2026-11-25T10:00:00.000Z',
    read: false,
  }

  beforeEach(() => {
    vi.mocked(repository.getNotifications).mockResolvedValue([notification])
    vi.spyOn(repository, 'markNotificationRead').mockResolvedValue(undefined)
  })

  it('restyles filters, preferences and rows without losing the live hooks', async () => {
    wrap(<NotificationsPage />)

    const all = screen.getByRole('button', { name: 'all' })
    const unread = screen.getByRole('button', { name: /unread/ })
    expect(all).toHaveClass(
      'rounded-r4', 'border-line', 'bg-surface', 'text-text',
      'focus-visible:ring-2', 'focus-visible:ring-accent',
    )
    expect(unread).toHaveClass(
      'rounded-r4', 'border-line', 'bg-panel', 'text-muted',
      'focus-visible:ring-2', 'focus-visible:ring-accent',
    )
    expect(all).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(unread)
    await waitFor(() =>
      expect(unread).toHaveAttribute('aria-pressed', 'true'))

    const preferences = document.querySelector(
      '[data-reminder-preferences]',
    ) as HTMLElement
    expect(preferences).toHaveClass('rounded-r5', 'border-line', 'bg-panel')
    expect(within(preferences).getByRole('button', {
      name: 'Save preferences',
    })).toBeEnabled()
    for (const input of preferences.querySelectorAll('input')) {
      expect((input as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)
    }

    const row = (await screen.findByText(notification.title)).closest(
      '[data-notification-id]',
    ) as HTMLElement
    expect(row).toHaveClass('rounded-r4', 'border-line', 'bg-panel')
    const markRead = within(row).getByRole('button', { name: 'Mark read' })
    expect(markRead).toHaveClass('rounded-r4', 'border-line', 'text-muted')
    await fireEvent.click(markRead)
    await waitFor(() => expect(
      repository.markNotificationRead,
    ).toHaveBeenCalledWith(notification.id))
  })
})

describe('ProfilePage restyle', () => {
  async function openDialog() {
    wrap(<MemoryRouter><ProfilePage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit profile' }))
    return screen.getByRole('dialog')
  }

  it('keeps labelled panels and a token dialog with a focus trap', async () => {
    wrap(<MemoryRouter><ProfilePage /></MemoryRouter>)
    const heading = await screen.findByRole('heading', {
      name: `@${playerFixtures[0].handle}`,
    })
    expect(heading).toHaveClass('font-display', 'text-text')
    const rolePanel = document.querySelector('[data-role-panel]') as HTMLElement
    expect(rolePanel).toHaveClass('rounded-r5', 'border-line', 'bg-panel')

    const dialog = await openDialog()
    expect(dialog).toHaveAttribute('role', 'dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveClass('rounded-r5', 'border-line', 'bg-panel')
    expect(dialog).toHaveClass('overflow-y-auto')
    for (const label of ['Handle', 'Display name', 'City', 'Bio']) {
      const field = within(dialog).getByLabelText(label)
      expect(field).toHaveClass('rounded-r4', 'border-line')
      expect((field as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)
    }
    expect(within(dialog).getByRole('button', {
      name: /Save changes/i,
    })).toBeEnabled()
    expect(within(dialog).getByRole('button', {
      name: 'Close edit profile',
    })).toHaveClass('rounded-r4', 'focus-visible:ring-2')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('SettingsPage restyle', () => {
  it('keeps every section, labelled control and action on token surfaces', async () => {
    wrap(<MemoryRouter><SettingsPage /></MemoryRouter>)

    for (const section of ['account', 'privacy', 'identifiers', 'verification', 'data-rights']) {
      const panel = await waitFor(() => {
        const node = document.querySelector(
          `[data-settings-section="${section}"]`,
        ) as HTMLElement
        expect(node).not.toBeNull()
        return node
      })
      expect(panel).toHaveClass('rounded-r5', 'border-line', 'bg-panel')
    }

    const visibility = screen.getByLabelText('Who can see my profile')
    expect(visibility).toHaveClass('rounded-r4', 'border-line')
    for (const label of [
      'Proof reference',
      'Type DELETE to confirm',
    ]) {
      expect(screen.getByLabelText(label)).toHaveClass(
        'rounded-r4', 'border-line',
      )
    }
    for (const name of [
      'Save privacy settings',
      'Save game IDs & social links',
      'Submit verification request',
      'Export my data (JSON)',
      'Export my data (CSV)',
      'Delete my account',
    ]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
  })
})
