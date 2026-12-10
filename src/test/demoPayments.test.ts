import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEMO_WALLET_STORAGE_KEY,
  demoWalletKey,
  getAllDemoWallets,
  getDemoWallet,
  resetDemoWallet,
  simulateTransaction,
} from '@/lib/demoPayments'

const DEFAULT_PLAYER = 'p_you'

function emptyWallet(playerId = DEFAULT_PLAYER) {
  return { playerId, balance: 0, transactions: [] }
}

function legacyWallet() {
  return {
    balance: 500,
    transactions: [
      {
        id: 'legacy_tx_1',
        type: 'deposit',
        amount: 500,
        status: 'completed',
        createdAt: '2026-01-01T00:00:00.000Z',
        label: 'Legacy deposit',
      },
    ],
  }
}

function legacyOnSpotTransaction() {
  return {
    id: 'legacy_due_1',
    type: 'entry_fee',
    amount: 8000,
    status: 'completed',
    createdAt: '2026-01-02T00:00:00.000Z',
    label: 'Legacy venue fee',
    settlement: 'on_spot',
  }
}

function walletPairs(wallets: Array<{ playerId: string; balance: number }>) {
  return wallets
    .map((wallet) => [wallet.playerId, wallet.balance] as const)
    .sort(([left], [right]) => left.localeCompare(right))
}

function throwingStorage() {
  return {
    get length() {
      throw new Error('storage unavailable')
    },
    key: () => {
      throw new Error('storage unavailable')
    },
    getItem: () => {
      throw new Error('storage unavailable')
    },
    setItem: () => {
      throw new Error('storage unavailable')
    },
    removeItem: () => {
      throw new Error('storage unavailable')
    },
    clear: () => {
      throw new Error('storage unavailable')
    },
  } as unknown as Storage
}

beforeEach(() => {
  localStorage.clear()
  resetDemoWallet()
  resetDemoWallet('p_a')
  resetDemoWallet('p_b')
  resetDemoWallet('p_c')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('demo payment ledger', () => {
  it('starts with a zero balance and an empty ledger', () => {
    expect(DEMO_WALLET_STORAGE_KEY).toBe('tretmax:payments-demo:v1')
    expect(demoWalletKey('p_a')).toBe('tretmax:payments-demo:v1:p_a')
    expect(getDemoWallet()).toEqual(emptyWallet())
  })

  it('a deposit increases the balance and records a completed prepaid transaction', async () => {
    const transaction = await simulateTransaction({ type: 'deposit', amount: 500, label: 'Demo top-up' })

    expect(transaction).toEqual(
      expect.objectContaining({
        type: 'deposit',
        amount: 500,
        label: 'Demo top-up',
        status: 'completed',
        settlement: 'prepaid',
        playerId: DEFAULT_PLAYER,
      }),
    )
    expect(getDemoWallet()).toEqual({ playerId: DEFAULT_PLAYER, balance: 500, transactions: [transaction] })
  })

  it('a withdrawal decreases the balance and records a completed transaction', async () => {
    await simulateTransaction({ type: 'deposit', amount: 500, label: 'Demo top-up' })

    const transaction = await simulateTransaction({ type: 'withdrawal', amount: 200, label: 'Demo cash out' })

    expect(transaction).toEqual(expect.objectContaining({ type: 'withdrawal', amount: 200, status: 'completed' }))
    expect(getDemoWallet().balance).toBe(300)
    expect(getDemoWallet().transactions).toHaveLength(2)
  })

  it('prize credits and entry-fee debits adjust the balance in opposite directions', async () => {
    await simulateTransaction({ type: 'deposit', amount: 1000, label: 'Starting credit' })
    await simulateTransaction({ type: 'prize', amount: 250, label: 'Demo prize' })
    await simulateTransaction({ type: 'entry_fee', amount: 400, label: 'Demo entry fee' })

    const wallet = getDemoWallet()
    expect(wallet.balance).toBe(850)
    expect(wallet.transactions.map((transaction) => transaction.type)).toEqual(['deposit', 'prize', 'entry_fee'])
    expect(wallet.transactions.every((transaction) => transaction.status === 'completed')).toBe(true)
    expect(wallet.transactions.every((transaction) => transaction.settlement === 'prepaid')).toBe(true)
  })

  it('a prepaid entry fee debits and records prepaid settlement by default', async () => {
    await simulateTransaction({ type: 'deposit', amount: 8000, label: 'Demo deposit' })

    const transaction = await simulateTransaction({ type: 'entry_fee', amount: 8000, label: 'Demo entry fee' })

    expect(transaction).toMatchObject({ type: 'entry_fee', amount: 8000, settlement: 'prepaid' })
    expect(getDemoWallet().balance).toBe(0)
    expect(localStorage.getItem(demoWalletKey(DEFAULT_PLAYER))).not.toBeNull()
  })

  it('rejects an unaffordable withdrawal without mutating the ledger', async () => {
    await simulateTransaction({ type: 'deposit', amount: 100, label: 'Small credit' })
    const before = getDemoWallet()

    await expect(simulateTransaction({ type: 'withdrawal', amount: 200, label: 'Too much' })).rejects.toThrow(
      'Insufficient demo balance.',
    )

    expect(getDemoWallet()).toEqual(before)
  })

  it('rejects an unaffordable prepaid entry fee without mutating the ledger', async () => {
    await simulateTransaction({ type: 'deposit', amount: 100, label: 'Small credit' })
    const before = getDemoWallet()

    await expect(simulateTransaction({ type: 'entry_fee', amount: 200, label: 'Too much' })).rejects.toThrow(
      'Insufficient demo balance.',
    )

    expect(getDemoWallet()).toEqual(before)
  })

  it('rejects zero, negative and fractional amounts without mutating the ledger', async () => {
    await simulateTransaction({ type: 'deposit', amount: 100, label: 'Small credit' })
    const before = getDemoWallet()

    for (const amount of [0, -5, 12.5]) {
      await expect(simulateTransaction({ type: 'deposit', amount, label: 'Bad amount' })).rejects.toThrow(
        /positive integer/i,
      )
    }

    expect(getDemoWallet()).toEqual(before)
  })

  it('rejects an out-of-union transaction type without mutating the ledger', async () => {
    await simulateTransaction({ type: 'deposit', amount: 100, label: 'Starting credit' })
    const before = getDemoWallet()
    const invalidInput = {
      type: 'bonus',
      amount: 50,
      label: 'Unsupported type',
    } as unknown as Parameters<typeof simulateTransaction>[0]

    await expect(simulateTransaction(invalidInput)).rejects.toThrow(/unsupported transaction type/i)

    expect(getDemoWallet()).toEqual(before)
  })

  it('recovers from unreadable stored JSON with a zero balance', () => {
    localStorage.setItem(demoWalletKey(DEFAULT_PLAYER), '{not-json')

    expect(getDemoWallet()).toEqual(emptyWallet())
  })

  it('recovers from a malformed stored wallet shape', () => {
    localStorage.setItem(
      demoWalletKey(DEFAULT_PLAYER),
      JSON.stringify({ balance: 'lots', transactions: [{ id: 'partial' }] }),
    )

    expect(getDemoWallet()).toEqual(emptyWallet())
  })

  it('reset clears the legacy key and the default scoped wallet', async () => {
    await simulateTransaction({ type: 'deposit', amount: 500, label: 'Demo top-up' })
    localStorage.setItem(DEMO_WALLET_STORAGE_KEY, JSON.stringify(legacyWallet()))

    resetDemoWallet()

    expect(getDemoWallet()).toEqual(emptyWallet())
    expect(localStorage.getItem(DEMO_WALLET_STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(demoWalletKey(DEFAULT_PLAYER))).toBeNull()
  })

  it('resetting a non-default player leaves an unmigrated legacy wallet intact', () => {
    localStorage.setItem(DEMO_WALLET_STORAGE_KEY, JSON.stringify(legacyWallet()))

    resetDemoWallet('p_a')

    expect(localStorage.getItem(DEMO_WALLET_STORAGE_KEY)).not.toBeNull()
    expect(getDemoWallet().balance).toBe(500)
  })

  it('rejects an unknown settlement value without mutating the ledger', async () => {
    await simulateTransaction({ type: 'deposit', amount: 100, label: 'Small credit' })
    const before = getDemoWallet()
    const invalidInput = {
      type: 'deposit',
      amount: 10,
      label: 'Bad settlement',
      settlement: 'later',
    } as unknown as Parameters<typeof simulateTransaction>[0]

    await expect(simulateTransaction(invalidInput)).rejects.toThrow('Unsupported settlement type.')

    expect(getDemoWallet()).toEqual(before)
  })

  it('never calls fetch while reading or simulating the demo ledger', async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('network calls are not allowed in the demo ledger')
    })
    vi.stubGlobal('fetch', fetchSpy)

    getDemoWallet()
    await simulateTransaction({ type: 'deposit', amount: 10, label: 'Offline credit' })
    getAllDemoWallets()

    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('player-scoped demo wallets', () => {
  it('isolates balances and transactions between two players in one browser', async () => {
    await simulateTransaction({ type: 'deposit', amount: 500, label: 'Alice credit' }, 'p_a')

    expect(getDemoWallet('p_a').balance).toBe(500)
    expect(getDemoWallet('p_b')).toEqual(emptyWallet('p_b'))

    await simulateTransaction({ type: 'deposit', amount: 200, label: 'Bob credit' }, 'p_b')

    expect(getDemoWallet('p_a').balance).toBe(500)
    expect(getDemoWallet('p_b').balance).toBe(200)
    expect(getDemoWallet('p_a').transactions.map((transaction) => transaction.label)).toEqual(['Alice credit'])
    expect(getDemoWallet('p_b').transactions.map((transaction) => transaction.label)).toEqual(['Bob credit'])
    expect(getDemoWallet('p_a').transactions.every((transaction) => transaction.playerId === 'p_a')).toBe(true)
    expect(getDemoWallet('p_b').transactions.every((transaction) => transaction.playerId === 'p_b')).toBe(true)
  })

  it('aggregates every scoped wallet for the admin finance view', async () => {
    await simulateTransaction({ type: 'deposit', amount: 500, label: 'Alice credit' }, 'p_a')
    await simulateTransaction({ type: 'deposit', amount: 200, label: 'Bob credit' }, 'p_b')

    const wallets = getAllDemoWallets()

    expect(wallets).toHaveLength(2)
    expect(walletPairs(wallets)).toEqual([
      ['p_a', 500],
      ['p_b', 200],
    ])
    expect(wallets.reduce((sum, wallet) => sum + wallet.balance, 0)).toBe(700)
  })

  it('uses a player-aware memory fallback when storage is unavailable', async () => {
    vi.stubGlobal('localStorage', throwingStorage())

    await simulateTransaction({ type: 'deposit', amount: 300, label: 'Memory credit A' }, 'p_a')
    await simulateTransaction({ type: 'deposit', amount: 100, label: 'Memory credit B' }, 'p_b')

    expect(getDemoWallet('p_a').balance).toBe(300)
    expect(getDemoWallet('p_b').balance).toBe(100)
    expect(walletPairs(getAllDemoWallets())).toEqual([
      ['p_a', 300],
      ['p_b', 100],
    ])
  })

  it('clears only the requested scoped wallet when called with a player id', async () => {
    await simulateTransaction({ type: 'deposit', amount: 300, label: 'Alice credit' }, 'p_a')
    await simulateTransaction({ type: 'deposit', amount: 100, label: 'Bob credit' }, 'p_b')

    resetDemoWallet('p_a')

    expect(getDemoWallet('p_a')).toEqual(emptyWallet('p_a'))
    expect(getDemoWallet('p_b').balance).toBe(100)
  })

  it('forces a tampered stored row to the scoped wallet owner', () => {
    localStorage.setItem(
      demoWalletKey('p_a'),
      JSON.stringify({ balance: 100, transactions: [{ ...legacyWallet().transactions[0], playerId: 'p_b' }] }),
    )

    expect(getDemoWallet('p_a').transactions[0].playerId).toBe('p_a')
  })
})

describe('on-spot settlement removal', () => {
  it('rejects an on-spot entry fee without debiting a zero-balance player', async () => {
    const before = getDemoWallet('p_c')
    const onSpotInput = {
      type: 'entry_fee',
      amount: 8000,
      label: 'Inferno Solo Series',
      settlement: 'on_spot',
    } as unknown as Parameters<typeof simulateTransaction>[0]

    await expect(simulateTransaction(onSpotInput, 'p_c')).rejects.toThrow('Unsupported settlement type.')

    expect(getDemoWallet('p_c')).toEqual(before)
  })

  it('rejects on-spot settlement for every transaction type', async () => {
    await simulateTransaction({ type: 'deposit', amount: 500, label: 'Demo deposit' }, 'p_c')
    const before = getDemoWallet('p_c')

    for (const type of ['deposit', 'withdrawal', 'entry_fee', 'prize'] as const) {
      const onSpotInput = {
        type,
        amount: 100,
        label: 'Bad settlement',
        settlement: 'on_spot',
      } as unknown as Parameters<typeof simulateTransaction>[0]

      await expect(simulateTransaction(onSpotInput, 'p_c')).rejects.toThrow('Unsupported settlement type.')
    }

    expect(getDemoWallet('p_c')).toEqual(before)
  })

  it('debits every entry-fee transaction even when a legacy on-spot row is stored', async () => {
    localStorage.setItem(
      demoWalletKey('p_c'),
      JSON.stringify({ balance: 500, transactions: [legacyOnSpotTransaction()] }),
    )

    const transaction = await simulateTransaction({ type: 'entry_fee', amount: 400, label: 'Prepaid entry fee' }, 'p_c')
    const wallet = getDemoWallet('p_c')

    expect(transaction).toMatchObject({ type: 'entry_fee', amount: 400, settlement: 'prepaid' })
    expect(wallet.balance).toBe(100)
    expect(wallet.transactions.map((stored) => stored.settlement)).toEqual(['prepaid', 'prepaid'])
    expect(JSON.parse(localStorage.getItem(demoWalletKey('p_c'))!).transactions[0].settlement).toBe('prepaid')
  })

  it('normalises a stored on-spot row to prepaid when the wallet is read', () => {
    localStorage.setItem(
      demoWalletKey('p_c'),
      JSON.stringify({ balance: 500, transactions: [legacyOnSpotTransaction()] }),
    )

    expect(getDemoWallet('p_c').transactions[0]).toMatchObject({
      ...legacyOnSpotTransaction(),
      settlement: 'prepaid',
      playerId: 'p_c',
    })
  })
})

describe('legacy demo wallet migration', () => {
  it('migrates a legacy wallet once into the default player with normalized rows', () => {
    localStorage.setItem(
      DEMO_WALLET_STORAGE_KEY,
      JSON.stringify({ ...legacyWallet(), transactions: [{ ...legacyWallet().transactions[0], playerId: 'p_old' }] }),
    )

    const wallet = getDemoWallet()

    expect(wallet).toEqual({
      playerId: DEFAULT_PLAYER,
      balance: 500,
      transactions: [
        {
          ...legacyWallet().transactions[0],
          settlement: 'prepaid',
          playerId: DEFAULT_PLAYER,
        },
      ],
    })
    expect(localStorage.getItem(DEMO_WALLET_STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(demoWalletKey(DEFAULT_PLAYER))).not.toBeNull()

    localStorage.setItem(demoWalletKey(DEFAULT_PLAYER), JSON.stringify({ ...legacyWallet(), balance: 1, transactions: [] }))
    expect(getDemoWallet().balance).toBe(1)
  })

  it('normalises on-spot rows while migrating a legacy wallet', () => {
    localStorage.setItem(
      DEMO_WALLET_STORAGE_KEY,
      JSON.stringify({ ...legacyWallet(), transactions: [legacyOnSpotTransaction()] }),
    )

    const wallet = getDemoWallet()

    expect(wallet.transactions[0]).toMatchObject({ settlement: 'prepaid', playerId: DEFAULT_PLAYER })
    expect(localStorage.getItem(DEMO_WALLET_STORAGE_KEY)).toBeNull()
  })

  it('does not overwrite a scoped wallet with the legacy wallet', () => {
    localStorage.setItem(demoWalletKey(DEFAULT_PLAYER), JSON.stringify({ ...legacyWallet(), balance: 100, transactions: [] }))
    localStorage.setItem(DEMO_WALLET_STORAGE_KEY, JSON.stringify(legacyWallet()))

    expect(getDemoWallet().balance).toBe(100)
    expect(localStorage.getItem(DEMO_WALLET_STORAGE_KEY)).not.toBeNull()
  })

  it('includes a still-present legacy wallet in the aggregate', () => {
    localStorage.setItem(DEMO_WALLET_STORAGE_KEY, JSON.stringify(legacyWallet()))

    const wallets = getAllDemoWallets()

    expect(wallets).toHaveLength(1)
    expect(wallets[0]).toMatchObject({ playerId: DEFAULT_PLAYER, balance: 500 })
    expect(wallets[0].transactions[0]).toMatchObject({ settlement: 'prepaid', playerId: DEFAULT_PLAYER })
  })

  it('does not double-count a legacy wallet alongside a scoped p_you wallet', () => {
    localStorage.setItem(
      demoWalletKey(DEFAULT_PLAYER),
      JSON.stringify({ ...legacyWallet(), balance: 100, transactions: [] }),
    )
    localStorage.setItem(DEMO_WALLET_STORAGE_KEY, JSON.stringify(legacyWallet()))

    const wallets = getAllDemoWallets()

    expect(walletPairs(wallets)).toEqual([[DEFAULT_PLAYER, 100]])
  })

  it('recovers from a malformed legacy wallet without migrating it', () => {
    localStorage.setItem(DEMO_WALLET_STORAGE_KEY, '{not-json')

    expect(getDemoWallet()).toEqual(emptyWallet())
    expect(getAllDemoWallets()).toEqual([])
  })
})
