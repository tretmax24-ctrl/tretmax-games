export const PAYMENTS_ENABLED = false

export const DEMO_WALLET_STORAGE_KEY = 'tretmax:payments-demo:v1'

export function demoWalletKey(playerId: string): string {
  return `${DEMO_WALLET_STORAGE_KEY}:${playerId}`
}

export type DemoTransactionSettlement = 'prepaid' | 'on_spot'

export interface DemoTransaction {
  id: string
  type: 'deposit' | 'withdrawal' | 'entry_fee' | 'prize'
  amount: number
  status: 'pending' | 'completed' | 'failed'
  createdAt: string
  label: string
  settlement: DemoTransactionSettlement
  playerId: string
}

export interface DemoWallet {
  playerId: string
  balance: number
  transactions: DemoTransaction[]
}

type StoredTransaction = Omit<DemoTransaction, 'settlement' | 'playerId'> & {
  settlement?: unknown
  playerId?: unknown
}

interface StoredWallet {
  balance: number
  transactions: StoredTransaction[]
  playerId?: unknown
}

const DEFAULT_PLAYER = 'p_you'
const SCOPED_KEY_PREFIX = `${DEMO_WALLET_STORAGE_KEY}:`

let sequence = 0
const memoryFallback = new Map<string, DemoWallet>()

function emptyWallet(playerId: string): DemoWallet {
  return { playerId, balance: 0, transactions: [] }
}

function cloneWallet(wallet: DemoWallet): DemoWallet {
  return {
    playerId: wallet.playerId,
    balance: wallet.balance,
    transactions: wallet.transactions.map((transaction) => ({ ...transaction })),
  }
}

function isStoredTransaction(value: unknown): value is StoredTransaction {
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

function isStoredWallet(value: unknown): value is StoredWallet {
  if (!value || typeof value !== 'object') return false
  const wallet = value as Record<string, unknown>
  return (
    typeof wallet.balance === 'number' &&
    Number.isInteger(wallet.balance) &&
    wallet.balance >= 0 &&
    Array.isArray(wallet.transactions) &&
    wallet.transactions.every(isStoredTransaction)
  )
}

function normalizeWallet(wallet: StoredWallet, playerId: string): DemoWallet {
  return {
    playerId,
    balance: wallet.balance,
    transactions: wallet.transactions.map((transaction) => ({
      id: transaction.id,
      type: transaction.type,
      amount: transaction.amount,
      status: transaction.status,
      createdAt: transaction.createdAt,
      label: transaction.label,
      settlement: transaction.settlement === 'on_spot' ? 'on_spot' : 'prepaid',
      playerId,
    })),
  }
}

function parseWallet(raw: string | null, playerId: string): DemoWallet | null {
  if (raw === null) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isStoredWallet(parsed) ? normalizeWallet(parsed, playerId) : null
  } catch {
    return null
  }
}

function readWallet(playerId: string): DemoWallet {
  let scopedRaw: string | null
  try {
    scopedRaw = localStorage.getItem(demoWalletKey(playerId))
  } catch {
    return cloneWallet(memoryFallback.get(playerId) ?? emptyWallet(playerId))
  }

  if (scopedRaw !== null) {
    return parseWallet(scopedRaw, playerId) ?? emptyWallet(playerId)
  }

  if (playerId !== DEFAULT_PLAYER) return emptyWallet(playerId)

  let legacyRaw: string | null
  try {
    legacyRaw = localStorage.getItem(DEMO_WALLET_STORAGE_KEY)
  } catch {
    return cloneWallet(memoryFallback.get(playerId) ?? emptyWallet(playerId))
  }

  const migrated = parseWallet(legacyRaw, DEFAULT_PLAYER)
  if (migrated) {
    writeWallet(DEFAULT_PLAYER, migrated)
    try {
      localStorage.removeItem(DEMO_WALLET_STORAGE_KEY)
    } catch {
      // The scoped wallet is already written; a failing removal leaves a harmless duplicate.
    }
    return migrated
  }

  return emptyWallet(playerId)
}

function writeWallet(playerId: string, wallet: DemoWallet): void {
  const next = cloneWallet(normalizeWallet(wallet, playerId))
  try {
    localStorage.setItem(demoWalletKey(playerId), JSON.stringify(next))
    memoryFallback.delete(playerId)
  } catch {
    memoryFallback.set(playerId, next)
  }
}

function nextId(): string {
  sequence += 1
  return `demo_tx_${Date.now().toString(36)}_${sequence.toString(36)}`
}

function memoryWallets(): DemoWallet[] {
  return [...memoryFallback.entries()].map(([playerId, wallet]) => cloneWallet(normalizeWallet(wallet, playerId)))
}

function storageKeys(): string[] {
  const keys: string[] = []
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index)
    if (key !== null) keys.push(key)
  }
  return keys
}

export function getDemoWallet(playerId: string = DEFAULT_PLAYER): DemoWallet {
  return cloneWallet(readWallet(playerId))
}

export function getAllDemoWallets(): DemoWallet[] {
  let keys: string[]
  try {
    keys = storageKeys()
  } catch {
    return memoryWallets()
  }

  const wallets: DemoWallet[] = []
  for (const key of keys) {
    if (!key.startsWith(SCOPED_KEY_PREFIX)) continue
    const playerId = key.slice(SCOPED_KEY_PREFIX.length)
    if (playerId.length > 0) wallets.push(getDemoWallet(playerId))
  }

  try {
    if (!keys.includes(demoWalletKey(DEFAULT_PLAYER))) {
      const legacyRaw = localStorage.getItem(DEMO_WALLET_STORAGE_KEY)
      const legacy = parseWallet(legacyRaw, DEFAULT_PLAYER)
      if (legacy) wallets.push(legacy)
    }
  } catch {
    return memoryWallets()
  }

  return wallets.length > 0 ? wallets : memoryWallets()
}

export async function simulateTransaction(
  input: {
    type: DemoTransaction['type']
    amount: number
    label: string
    settlement?: DemoTransactionSettlement
  },
  playerId: string = DEFAULT_PLAYER,
): Promise<DemoTransaction> {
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

  if (input.settlement !== undefined && input.settlement !== 'prepaid' && input.settlement !== 'on_spot') {
    throw new Error('Unsupported settlement type.')
  }

  const settlement: DemoTransactionSettlement = input.settlement ?? 'prepaid'
  if (settlement === 'on_spot' && input.type !== 'entry_fee') {
    throw new Error('On-spot settlement is only valid for entry fees.')
  }

  const wallet = readWallet(playerId)
  const isCredit = input.type === 'deposit' || input.type === 'prize'
  const isDebit = input.type === 'withdrawal' || (input.type === 'entry_fee' && settlement === 'prepaid')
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
    settlement,
    playerId,
  }

  if (isCredit) wallet.balance += input.amount
  if (isDebit) wallet.balance -= input.amount
  wallet.transactions.push(transaction)
  writeWallet(playerId, wallet)

  return { ...transaction }
}

export function resetDemoWallet(playerId: string = DEFAULT_PLAYER): void {
  memoryFallback.delete(playerId)
  try {
    localStorage.removeItem(demoWalletKey(playerId))
    if (playerId === DEFAULT_PLAYER) localStorage.removeItem(DEMO_WALLET_STORAGE_KEY)
  } catch {
    // The in-memory fallback for this player is already cleared.
  }
}
