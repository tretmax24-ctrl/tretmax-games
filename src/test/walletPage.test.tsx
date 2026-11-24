import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PAYMENTS_ENABLED, resetDemoWallet, simulateTransaction } from '@/lib/demoPayments'
import { WalletPage } from '@/pages/WalletPage'

const BANNER = 'Demo only — no money moves. No payment provider is connected.'

beforeEach(() => {
  resetDemoWallet()
})

afterEach(() => {
  resetDemoWallet()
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
    await simulateTransaction({ type: 'prize', amount: 250, label: 'Demo prize' })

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
