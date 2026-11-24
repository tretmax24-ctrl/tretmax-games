import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { demoWalletKey, PAYMENTS_ENABLED, resetDemoWallet, simulateTransaction } from '@/lib/demoPayments'
import { WalletPage } from '@/pages/WalletPage'
import { useAuth } from '@/store/useAuth'

const BANNER = 'Demo only — no money moves. No payment provider is connected.'

const scopeCopy = (handle: string) =>
  `This balance belongs to the signed-in player (${handle}) and is stored only in this browser.`
const WITHDRAWAL_COPY = 'Withdrawal simulation requires a demo balance and performs no payout.'

function signInAs(playerId: string, handle = playerId) {
  useAuth.setState({ playerId, email: `${playerId}@tretmax.local`, role: 'player', handle })
}

beforeEach(() => {
  resetDemoWallet()
  resetDemoWallet('p_alice')
  resetDemoWallet('p_bob')
  signInAs('p_you', 'You')
})

afterEach(() => {
  resetDemoWallet()
  resetDemoWallet('p_alice')
  resetDemoWallet('p_bob')
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
})

function simulate(kind: 'deposit' | 'withdrawal', amount: string) {
  fireEvent.change(screen.getByLabelText('Amount (UGX)'), { target: { value: amount } })
  fireEvent.click(screen.getByRole('button', { name: kind === 'deposit' ? 'Simulate deposit' : 'Simulate withdrawal' }))
}

describe('WalletPage demo shell', () => {
  it('renders the demo banner, a zero balance and an empty ledger', () => {
    render(<WalletPage />)

    expect(screen.getByRole('heading', { name: 'Wallet (demo)' })).toBeInTheDocument()
    expect(screen.getByText(BANNER)).toBeInTheDocument()
    expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 0')
    expect(screen.getByText('No transactions yet')).toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('keeps both simulations enabled and exposes a polite live status region', () => {
    render(<WalletPage />)

    expect(screen.getByRole('button', { name: 'Simulate deposit' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Simulate withdrawal' })).toBeEnabled()
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')
  })

  it('shows the whole-UGX amount hint before any simulation is submitted', () => {
    render(<WalletPage />)

    expect(screen.getByText('Whole UGX amounts only.')).toBeInTheDocument()
    expect(screen.getByLabelText('Amount (UGX)')).toHaveAccessibleDescription('Whole UGX amounts only.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows only the signed-in player\'s balance and transactions', async () => {
    await simulateTransaction({ type: 'deposit', amount: 900, label: 'Alice deposit' }, 'p_alice')
    await simulateTransaction({ type: 'deposit', amount: 350, label: 'Bob deposit' }, 'p_bob')
    signInAs('p_bob', 'Bob')

    render(<WalletPage />)

    expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 350')
    expect(screen.getByText('Bob deposit')).toBeInTheDocument()
    expect(screen.queryByText('Alice deposit')).not.toBeInTheDocument()
    expect(screen.queryByText('UGX 900')).not.toBeInTheDocument()
  })

  it('explains wallet scope and that withdrawal simulation performs no payout', () => {
    signInAs('p_bob', 'Bob')

    render(<WalletPage />)

    expect(screen.getByText(scopeCopy('Bob'))).toBeInTheDocument()
    expect(screen.getByText(WITHDRAWAL_COPY)).toBeInTheDocument()
  })

  it('reloads the wallet when the signed-in player changes', async () => {
    await simulateTransaction({ type: 'deposit', amount: 900, label: 'Alice deposit' }, 'p_alice')
    await simulateTransaction({ type: 'deposit', amount: 350, label: 'Bob deposit' }, 'p_bob')
    signInAs('p_alice', 'Alice')
    render(<WalletPage />)
    expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 900')

    act(() => signInAs('p_bob', 'Bob'))

    expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 350')
    expect(screen.getByText('Bob deposit')).toBeInTheDocument()
    expect(screen.queryByText('Alice deposit')).not.toBeInTheDocument()
  })

  it('a deposit updates the balance, the ledger and the live status', async () => {
    render(<WalletPage />)

    simulate('deposit', '500')

    await waitFor(() => expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 500'))
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('deposit')
    expect(rows[0]).toHaveTextContent('completed')
    expect(rows[0]).toHaveTextContent('UGX 500')
    expect(rows[0].querySelector('time')).not.toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Deposit simulated')
    expect(screen.getByText(BANNER)).toBeInTheDocument()
  })

  it('a withdrawal updates the balance and adds a withdrawal row', async () => {
    render(<WalletPage />)

    simulate('deposit', '500')
    await waitFor(() => expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 500'))

    simulate('withdrawal', '200')
    await waitFor(() => expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 300'))

    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('withdrawal')
    expect(rows[0]).toHaveTextContent('UGX 200')
    expect(screen.getByRole('status')).toHaveTextContent('Withdrawal simulated')
  })

  it('shows an inline validation error for a non-positive amount', async () => {
    render(<WalletPage />)

    simulate('deposit', '0')

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a whole number of UGX greater than zero.')
    expect(screen.getByLabelText('Amount (UGX)')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('shows the ledger error when a withdrawal exceeds the demo balance', async () => {
    render(<WalletPage />)

    simulate('deposit', '100')
    await waitFor(() => expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 100'))

    simulate('withdrawal', '500')

    expect(await screen.findByRole('alert')).toHaveTextContent('Insufficient demo balance.')
    expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 100')
  })

  it('renders a legacy on-spot entry fee as a signed debit with no venue-due copy', () => {
    localStorage.setItem(
      demoWalletKey('p_you'),
      JSON.stringify({
        balance: 0,
        transactions: [
          {
            id: 'legacy-due',
            type: 'entry_fee',
            amount: 700,
            status: 'completed',
            createdAt: '2026-01-02T00:00:00.000Z',
            label: 'Venue entry fee',
            settlement: 'on_spot',
          },
        ],
      }),
    )

    render(<WalletPage />)

    expect(screen.queryByText('Due at venue')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 0')
    const row = screen.getAllByRole('listitem')[0]
    expect(row).toHaveTextContent('Venue entry fee')
    expect(row).toHaveTextContent('UGX 700')
    expect(row.textContent).toMatch(/[-+\u2212]\s*UGX 700/)
    expect(screen.queryByText('Prize credited (demo)')).not.toBeInTheDocument()
    expect(document.querySelector('[data-demo-prize-status]')).toBeNull()
  })

  it('renders credits and debits with their signs', async () => {
    await simulateTransaction({ type: 'deposit', amount: 500, label: 'Demo deposit' }, 'p_you')
    await simulateTransaction({ type: 'withdrawal', amount: 200, label: 'Demo withdrawal' }, 'p_you')

    render(<WalletPage />)

    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0].textContent).toMatch(/[-+\u2212]\s*UGX 200/)
    expect(rows[1].textContent).toMatch(/\+\s*UGX 500/)
  })

  it('names planned providers as display-only placeholders', () => {
    render(<WalletPage />)

    expect(screen.getByText('MTN Mobile Money — coming soon')).toBeInTheDocument()
    expect(screen.getByText('Airtel Money — coming soon')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /coming soon/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /coming soon/i })).not.toBeInTheDocument()
  })

  it('states that real payments are disabled when the build flag is off', () => {
    expect(PAYMENTS_ENABLED).toBe(false)

    render(<WalletPage />)

    expect(screen.getByText('Real payments are disabled in this build.')).toBeInTheDocument()
  })

  it('shows a prize-credit status when the ledger contains a prize transaction', async () => {
    await simulateTransaction({ type: 'prize', amount: 250, label: 'Demo prize' }, 'p_you')

    render(<WalletPage />)

    const status = screen.getByText('Prize credited (demo)')
    expect(status).toBeInTheDocument()
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(screen.getByLabelText('Demo wallet balance')).toHaveTextContent('UGX 250')
  })

  it('omits the prize-credit status until a prize is credited', () => {
    render(<WalletPage />)

    expect(screen.queryByText('Prize credited (demo)')).not.toBeInTheDocument()
  })
})
