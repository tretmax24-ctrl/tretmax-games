export const PAYMENTS_ENABLED = false

export interface DemoTransaction {
  id: string
  type: 'deposit' | 'withdrawal' | 'entry_fee' | 'prize'
  amount: number
  status: 'pending' | 'completed' | 'failed'
  createdAt: string
  label: string
}

interface DemoWallet {
  balance: number
  transactions: DemoTransaction[]
}

const STORAGE_KEY = 'tretmax:payments-demo:v1'

let sequence = 0
let memoryFallback: DemoWallet | null = null

function emptyWallet(): DemoWallet {
  return { balance: 0, transactions: [] }
}

function cloneWallet(wallet: DemoWallet): DemoWallet {
  return {
    balance: wallet.balance,
    transactions: wallet.transactions.map((transaction) => ({ ...transaction })),
  }
}

function isTransaction(value: unknown): value is DemoTransaction {
  if (!value || typeof value !== 'object') return false
  const transaction = value as Record<string, unknown>
  return (
    typeof transaction.id === 'string' &&
    (transaction.type === 'deposit' ||
      transaction.type === 'withdrawal' ||
      transaction.type === 'entry_fee' ||
      transaction.type === 'prize') &&
    typeof transaction.amount === 'number' &&
    Number.isInteger(transaction.amount) &&
    transaction.amount > 0 &&
    (transaction.status === 'pending' || transaction.status === 'completed' || transaction.status === 'failed') &&
    typeof transaction.createdAt === 'string' &&
    !Number.isNaN(Date.parse(transaction.createdAt)) &&
    typeof transaction.label === 'string'
  )
}

function isWallet(value: unknown): value is DemoWallet {
  if (!value || typeof value !== 'object') return false
  const wallet = value as Record<string, unknown>
  return (
    typeof wallet.balance === 'number' &&
    Number.isInteger(wallet.balance) &&
    wallet.balance >= 0 &&
    Array.isArray(wallet.transactions) &&
    wallet.transactions.every(isTransaction)
  )
}

function readWallet(): DemoWallet {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return cloneWallet(memoryFallback ?? emptyWallet())
  }

  if (raw === null) return emptyWallet()

  try {
    const parsed: unknown = JSON.parse(raw)
    return isWallet(parsed) ? cloneWallet(parsed) : emptyWallet()
  } catch {
    return emptyWallet()
  }
}

function writeWallet(wallet: DemoWallet): void {
  const next = cloneWallet(wallet)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    memoryFallback = null
  } catch {
    memoryFallback = next
  }
}

function nextId(): string {
  sequence += 1
  return `demo_tx_${Date.now().toString(36)}_${sequence.toString(36)}`
}

export function getDemoWallet(): DemoWallet {
  return cloneWallet(readWallet())
}

export async function simulateTransaction(input: {
  type: DemoTransaction['type']
  amount: number
  label: string
}): Promise<DemoTransaction> {
  if (
    input.type !== 'deposit' &&
    input.type !== 'withdrawal' &&
    input.type !== 'entry_fee' &&
    input.type !== 'prize'
  ) {
    throw new Error('Unsupported transaction type.')
  }

  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('Amount must be a positive integer number of UGX.')
  }

  const wallet = readWallet()
  const isDebit = input.type === 'withdrawal' || input.type === 'entry_fee'
  if (isDebit && wallet.balance < input.amount) {
    throw new Error('Insufficient demo balance.')
  }

  const transaction: DemoTransaction = {
    id: nextId(),
    type: input.type,
    amount: input.amount,
    status: 'completed',
    createdAt: new Date().toISOString(),
    label: input.label,
  }

  wallet.balance += isDebit ? -input.amount : input.amount
  wallet.transactions.push(transaction)
  writeWallet(wallet)

  return { ...transaction }
}

export function resetDemoWallet(): void {
  memoryFallback = null
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    return
  }
}
