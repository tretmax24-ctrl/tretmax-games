import { useQuery } from '@tanstack/react-query'
import { LockKeyhole, Wallet } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { AdminPanel, ControlNote } from '@/components/admin/AdminPrimitives'
import { Badge } from '@/components/ui/primitives'
import { formatNumber } from '@/lib/utils'

/** Read-only configuration view. Actual money movement stays disabled. */
export function FinanceScreen() {
  const { data: tournaments } = useQuery({
    queryKey: queryKeys.tournaments({}),
    queryFn: () => repository.getTournaments(),
  })
  const totalPrizePool = (tournaments ?? []).reduce((sum, item) => sum + item.prizePool, 0)
  const paidEvents = (tournaments ?? []).filter((item) => item.entryType === 'paid')

  return (
    <div className="space-y-6" data-admin-screen="finance">
      <div className="flex items-start gap-3 rounded-xl border border-ember/25 bg-ember/[0.06] px-4 py-3 text-xs leading-relaxed text-white/60">
        <LockKeyhole aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ember" />
        <p>
          <span className="font-semibold text-white">Money movement disabled.</span> This screen only reports
          configured entry fees and prize pools. There are no wallets, transactions or payouts in this release.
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
    </div>
  )
}
