import { useQuery } from '@tanstack/react-query'
import { LockKeyhole, Wallet } from 'lucide-react'
import { repository } from '@/data'
import { getAllDemoWallets } from '@/lib/demoPayments'
import { queryKeys } from '@/lib/query'
import { AdminPanel, ControlNote } from '@/components/admin/AdminPrimitives'
import { Badge } from '@/components/ui/primitives'
import { formatDateTime, formatNumber } from '@/lib/utils'

/** Read-only configuration view. Actual money movement stays disabled. */
export function FinanceScreen() {
  const { data: tournaments } = useQuery({
    queryKey: queryKeys.tournaments({}),
    queryFn: () => repository.getTournaments(),
  })
  const totalPrizePool = (tournaments ?? []).reduce((sum, item) => sum + item.prizePool, 0)
  const paidEvents = (tournaments ?? []).filter((item) => item.entryType === 'paid')
  const demoWallets = getAllDemoWallets()
  const combinedDemoBalance = demoWallets.reduce((sum, wallet) => sum + wallet.balance, 0)
  const demoTransactions = demoWallets
    .flatMap((wallet) => wallet.transactions)
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))

  return (
    <div className="space-y-6" data-admin-screen="finance">
      <div className="flex items-start gap-3 rounded-xl border border-ember/25 bg-ember/[0.06] px-4 py-3 text-xs leading-relaxed text-white/60">
        <LockKeyhole aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ember" />
        <p>
          <span className="font-semibold text-white">Demo — no money moves.</span> This screen reports configured
          entry fees and prize pools alongside a local demo ledger. No provider is connected and no real balance exists.
        </p>
      </div>
      <ControlNote>
        <span className="font-semibold text-text">Read-only in this release</span> · Finance officers review configured values; payment integration is paused.
      </ControlNote>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="glass p-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Configured prize pool</p>
          <p className="numeric mt-2 text-2xl font-bold text-white">UGX {formatNumber(totalPrizePool)}</p>
        </div>
        <div className="glass p-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Paid events</p>
          <p className="numeric mt-2 text-2xl font-bold text-white">{paidEvents.length}</p>
        </div>
        <div className="glass p-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Integration status</p>
          <p className="mt-2"><Badge tone="ember" dot>Paused</Badge></p>
        </div>
      </div>

      <AdminPanel
        title="Entry fee configuration"
        subtitle="Display-only values from tournament settings"
        action={<Wallet aria-hidden="true" className="h-4 w-4 text-white/40" />}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs" data-admin-table>
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/40">
                <th scope="col" className="py-2 pr-4">Tournament</th>
                <th scope="col" className="py-2 pr-4">Entry type</th>
                <th scope="col" className="py-2 pr-4">Entry fee</th>
                <th scope="col" className="py-2">Prize pool</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {(tournaments ?? []).map((item) => (
                <tr key={item.id}>
                  <td className="py-3 pr-4 font-semibold text-white">{item.title}</td>
                  <td className="py-3 pr-4"><Badge tone={item.entryType === 'paid' ? 'violet' : 'volt'}>{item.entryType}</Badge></td>
                  <td className="numeric py-3 pr-4 tabular-nums text-white/70">UGX {formatNumber(item.entryFee)}</td>
                  <td className="numeric py-3 tabular-nums text-white/70">UGX {formatNumber(item.prizePool)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminPanel>

      <AdminPanel
        title="Demo ledger"
        subtitle="Local, display-only transactions. No provider, payout or real balance is connected."
      >
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-4">
          <p className="text-xs text-white/50">Combined demo balance</p>
          <p className="numeric text-xl font-bold text-white">UGX {formatNumber(combinedDemoBalance)}</p>
        </div>
        {demoTransactions.length === 0 ? (
          <p className="text-xs text-white/50">No demo transactions yet.</p>
        ) : (
          <ul className="divide-y divide-white/[0.05]" data-demo-ledger>
            {demoTransactions.slice(0, 6).map((transaction) => {
              const isVenueDue = transaction.settlement === 'on_spot'
              return (
                <li key={transaction.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs" data-demo-ledger-entry>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{transaction.label}</p>
                    {isVenueDue ? (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge tone="info">Due at venue</Badge>
                        <span className="text-[10px] uppercase tracking-wider text-white/40">
                          {formatDateTime(transaction.createdAt)}
                        </span>
                      </div>
                    ) : (
                      <p className="mt-0.5 text-[10px] uppercase tracking-wider text-white/40">
                        {transaction.type} · {formatDateTime(transaction.createdAt)}
                      </p>
                    )}
                  </div>
                  <p className="numeric tabular-nums text-white/70">
                    {isVenueDue ? '' : transaction.type === 'deposit' || transaction.type === 'prize' ? '+' : '−'}UGX{' '}
                    {formatNumber(transaction.amount)}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </AdminPanel>
    </div>
  )
}
