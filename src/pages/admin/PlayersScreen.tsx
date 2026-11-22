import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, Users } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { AdminPanel } from '@/components/admin/AdminPrimitives'
import { Badge, EmptyState } from '@/components/ui/primitives'
import { formatNumber } from '@/lib/utils'

/** Player management view: identity and ranking read-only, with team context. */
export function PlayersScreen() {
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const [search, setSearch] = useState('')
  const needle = search.trim().toLowerCase()
  const visible = (players ?? []).filter((player) =>
    `${player.handle} ${player.displayName} ${player.city} ${player.mainGame}`.toLowerCase().includes(needle),
  )

  return (
    <div className="space-y-6" data-admin-screen="players">
      <AdminPanel
        title="Registered players"
        subtitle="Profiles, rank points and team memberships across the platform"
        action={<span className="chip border-aqua/30 text-aqua">{players?.length ?? 0} players</span>}
      >
        <div className="mb-4 flex max-w-sm items-center gap-2">
          <Search aria-hidden="true" className="h-4 w-4 text-white/40" />
          <input
            aria-label="Search players"
            className="field"
            placeholder="Handle, city or game"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {visible.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No players match"
            description="Try a different handle, city or game."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs" data-admin-table>
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/40">
                  <th scope="col" className="py-2 pr-4">Player</th>
                  <th scope="col" className="py-2 pr-4">Location</th>
                  <th scope="col" className="py-2 pr-4">Main game</th>
                  <th scope="col" className="py-2 pr-4">Rank points</th>
                  <th scope="col" className="py-2">Teams</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {visible.map((player) => (
                  <tr key={player.id}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-white">@{player.handle}</p>
                      <p className="text-[10px] text-white/40">{player.displayName} · {player.id}</p>
                    </td>
                    <td className="py-3 pr-4 text-white/60">{player.city}, {player.country}</td>
                    <td className="py-3 pr-4"><Badge tone="violet">{player.mainGame}</Badge></td>
                    <td className="numeric py-3 pr-4 tabular-nums text-white/80">{formatNumber(player.stats.rankPoints)}</td>
                    <td className="py-3 text-white/60">{player.teamIds.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanel>
    </div>
  )
}
