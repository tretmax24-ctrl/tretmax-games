import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDemoWallet, resetDemoWallet, simulateTransaction } from '@/lib/demoPayments'

const STORAGE_KEY = 'tretmax:payments-demo:v1'

beforeEach(() => {
  resetDemoWallet()
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('demo payment ledger', () => {
  it('starts with a zero balance and an empty ledger', () => {
    expect(getDemoWallet()).toEqual({ balance: 0, transactions: [] })
  })

  it('a deposit increases the balance and records a completed transaction', async () => {
    const transaction = await simulateTransaction({ type: 'deposit', amount: 500, label: 'Demo top-up' })

    expect(transaction).toEqual(
      expect.objectContaining({
        type: 'deposit',
        amount: 500,
        label: 'Demo top-up',
        status: 'completed',
      }),
    )
    expect(getDemoWallet()).toEqual({ balance: 500, transactions: [transaction] })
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
  })

  it('rejects an unaffordable debit without mutating the ledger', async () => {
    await simulateTransaction({ type: 'deposit', amount: 100, label: 'Small credit' })
    const before = getDemoWallet()

    await expect(
      simulateTransaction({ type: 'withdrawal', amount: 200, label: 'Too much' }),
    ).rejects.toThrow(/insufficient demo balance/i)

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
    localStorage.setItem(STORAGE_KEY, '{not-json')

    expect(getDemoWallet()).toEqual({ balance: 0, transactions: [] })
  })

  it('recovers from a malformed stored wallet shape', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ balance: 'lots', transactions: [{ id: 'partial' }] }))

    expect(getDemoWallet()).toEqual({ balance: 0, transactions: [] })
  })

  it('reset clears the stored balance and transaction history', async () => {
    await simulateTransaction({ type: 'deposit', amount: 500, label: 'Demo top-up' })

    resetDemoWallet()

    expect(getDemoWallet()).toEqual({ balance: 0, transactions: [] })
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('never calls fetch while reading or simulating the demo ledger', async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('network calls are not allowed in the demo ledger')
    })
    vi.stubGlobal('fetch', fetchSpy)

    getDemoWallet()
    await simulateTransaction({ type: 'deposit', amount: 10, label: 'Offline credit' })

    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
