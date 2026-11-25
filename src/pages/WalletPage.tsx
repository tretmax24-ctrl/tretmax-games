import { useEffect, useState } from 'react'
import { Badge, Button, EmptyState, ErrorState, Panel } from '@/components/ui/primitives'
import { getDemoWallet, PAYMENTS_ENABLED, simulateTransaction, type DemoTransaction, type DemoWallet } from '@/lib/demoPayments'
import { cn, formatCurrency, formatDateTime } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'

type SimulationKind = Extract<DemoTransaction['type'], 'deposit' | 'withdrawal'>

const AMOUNT_HINT_ID = 'demo-wallet-amount-hint'
const AMOUNT_ERROR_ID = 'demo-wallet-amount-error'
const AMOUNT_HINT = 'Whole UGX amounts only.'
const INVALID_AMOUNT_MESSAGE = 'Enter a whole number of UGX greater than zero.'

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const PANEL_SURFACE = 'rounded-r5 border-line bg-panel'

function formatBalance(balance: number): string {
  // formatCurrency(0) is the free-entry label, not a numeric wallet balance.
  return balance === 0 ? 'UGX 0' : formatCurrency(balance)
}

function readWallet(playerId: string): DemoWallet | null {
  try {
    return getDemoWallet(playerId)
  } catch {
    return null
  }
}

export function WalletPage() {
  const { playerId, handle } = useAuth()
  const walletPlayerId = playerId ?? 'p_you'
  const [wallet, setWallet] = useState<DemoWallet | null>(() => readWallet(walletPlayerId))
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const hasPrizeCredit = wallet?.transactions.some((transaction) => transaction.type === 'prize') ?? false

  useEffect(() => {
    setWallet(readWallet(walletPlayerId))
    setError('')
    setStatus('')
  }, [walletPlayerId])

  async function runSimulation(kind: SimulationKind) {
    const raw = amount.trim()
    if (!/^\d+$/.test(raw) || Number(raw) <= 0) {
      setError(INVALID_AMOUNT_MESSAGE)
      setStatus('')
      return
    }

    setError('')
    try {
      const transaction = await simulateTransaction(
        {
          type: kind,
          amount: Number(raw),
          label: kind === 'deposit' ? 'Demo deposit' : 'Demo withdrawal',
        },
        walletPlayerId,
      )
      setWallet(getDemoWallet(walletPlayerId))
      setAmount('')
      setStatus(`${kind === 'deposit' ? 'Deposit' : 'Withdrawal'} simulated: ${formatCurrency(transaction.amount)}.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Simulation could not be completed.')
      setStatus('')
    }
  }

  if (wallet === null) {
    return (
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <ErrorState message="Demo wallet could not be loaded." onRetry={() => setWallet(readWallet(walletPlayerId))} />
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-text">Wallet (demo)</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Try wallet flows against a local ledger. Nothing entered here reaches a payment provider.
        </p>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          This balance belongs to the signed-in player ({handle ?? 'player'}) and is stored only in this browser.
        </p>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          Withdrawal simulation requires a demo balance and performs no payout.
        </p>
      </div>

      <div
        role="note"
        className="mb-6 rounded-r4 border border-warning/40 bg-warning/10 px-4 py-3 text-sm font-medium text-warning"
      >
        Demo only — no money moves. No payment provider is connected.
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-6">
          <Panel className={`${PANEL_SURFACE} p-5`}>
            <p className="text-xs font-medium text-muted">Balance</p>
            <p aria-label="Demo wallet balance" className="numeric mt-2 font-display text-3xl font-semibold text-text">
              {formatBalance(wallet.balance)}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted">Display-only UGX in this local demo wallet.</p>
            {hasPrizeCredit && (
              <p data-demo-prize-status aria-live="polite" className="mt-3 text-xs font-semibold text-success">
                Prize credited (demo)
              </p>
            )}
          </Panel>

          <Panel className="rounded-r5 border-line bg-surface p-5">
            <h2 className="font-display text-lg font-semibold text-text">
              Simulate a transaction
            </h2>
            <label htmlFor="demo-wallet-amount" className="mt-4 block text-xs font-medium text-muted">
              Amount (UGX)
            </label>
            <p id={AMOUNT_HINT_ID} className="mt-1.5 text-xs text-muted">{AMOUNT_HINT}</p>
            <input
              id="demo-wallet-amount"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              className={cn(
                'mt-1.5 w-full rounded-r4 border border-line bg-elevated',
                'px-3 py-2 text-sm text-text', FOCUS_RING,
              )}
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value)
                if (error) setError('')
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${AMOUNT_HINT_ID} ${AMOUNT_ERROR_ID}` : AMOUNT_HINT_ID}
            />
            {error && (
              <p id={AMOUNT_ERROR_ID} role="alert" className="mt-2 text-xs text-danger">
                {error}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" onClick={() => void runSimulation('deposit')}>
                Simulate deposit
              </Button>
              <Button type="button" variant="secondary" onClick={() => void runSimulation('withdrawal')}>
                Simulate withdrawal
              </Button>
            </div>
            <p role="status" aria-live="polite" className="mt-3 min-h-5 text-xs text-muted">
              {status}
            </p>
          </Panel>

          <Panel className={`${PANEL_SURFACE} p-5`}>
            <h2 className="font-display text-lg font-semibold text-text">
              Planned providers
            </h2>
            <p className="mt-3 text-sm text-muted">MTN Mobile Money — coming soon</p>
            <p className="mt-2 text-sm text-muted">Airtel Money — coming soon</p>
            {!PAYMENTS_ENABLED && (
              <p className="mt-3 text-xs leading-relaxed text-muted">Real payments are disabled in this build.</p>
            )}
          </Panel>
        </div>

        <div>
          <div className="mb-3">
            <h2 className="font-display text-lg font-semibold text-text">Transactions</h2>
            <p className="mt-1 text-xs text-muted">Newest entries appear first.</p>
          </div>
          {wallet.transactions.length === 0 ? (
            <EmptyState title="No transactions yet" description="Simulate a deposit to record your first entry." />
          ) : (
            <Panel className={PANEL_SURFACE}>
              <ul>
                {[...wallet.transactions].reverse().map((transaction) => {
                  const isCredit = transaction.type === 'deposit' || transaction.type === 'prize'
                  return (
                    <li key={transaction.id} className="data-row">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text">{transaction.label}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Badge tone={isCredit ? 'success' : 'warning'}>{transaction.type}</Badge>
                          <Badge tone={transaction.status === 'completed' ? 'neutral' : 'info'}>{transaction.status}</Badge>
                          <time dateTime={transaction.createdAt} className="text-xs text-muted">
                            {formatDateTime(transaction.createdAt)}
                          </time>
                        </div>
                      </div>
                      <span className={`numeric shrink-0 text-sm font-semibold ${isCredit ? 'text-success' : 'text-text'}`}>
                        {isCredit ? '+' : '-'}
                        {formatCurrency(transaction.amount)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </section>
  )
}
