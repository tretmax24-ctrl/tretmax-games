import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, Users } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { formatDate, formatNumber } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import { AdminPanel, ActionMessage } from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState, ErrorState } from '@/components/ui/primitives'
import type { VerificationStatus } from '@/types'

/** Player management view: identity, ranking read-only, with verification review. */
export function PlayersScreen() {
  const { playerId } = useAuth()
  const queryClient = useQueryClient()
  const { data: players, isError, refetch } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const { data: requests = [] } = useQuery({
    queryKey: queryKeys.verificationRequests('pending'),
    queryFn: () => repository.getVerificationRequests('pending'),
  })
  const [search, setSearch] = useState('')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const needle = search.trim().toLowerCase()
  const visible = (players ?? []).filter((player) =>
    `${player.handle} ${player.displayName} ${player.city} ${player.mainGame}`.toLowerCase().includes(needle),
  )
  const handleFor = (id: string) => players?.find((player) => player.id === id)?.handle ?? id

  const review = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: Exclude<VerificationStatus, 'pending'> }) =>
      repository.reviewVerificationRequest(id, decision, notes[id] ?? '', playerId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['verification-requests'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.players })
    },
  })

  if (isError) {
    return (
      <div data-admin-screen="players">
        <ErrorState message="Players could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  return (
    <div className="space-y-6" data-admin-screen="players">
      <AdminPanel
        title="Registered players"
        subtitle="Profiles, rank points and team memberships across the platform"
        className="rounded-r5 border-line bg-panel shadow-panel"
        action={<span className="chip border-info text-info">{players?.length ?? 0} players</span>}
      >
        <div className="mb-4 flex max-w-sm items-center gap-2">
          <Search aria-hidden="true" className="h-4 w-4 text-muted" />
          <input
            aria-label="Search players"
            className="field rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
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
                <tr className="border-b border-line text-[10px] text-muted">
                  <th scope="col" className="py-2 pr-4">Player</th>
                  <th scope="col" className="py-2 pr-4">Location</th>
                  <th scope="col" className="py-2 pr-4">Main game</th>
                  <th scope="col" className="py-2 pr-4">Rank points</th>
                  <th scope="col" className="py-2">Teams</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((player) => (
                  <tr key={player.id}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-text">@{player.handle}</p>
                      <p className="text-[10px] text-muted">{player.displayName} · {player.id}</p>
                    </td>
                    <td className="py-3 pr-4 text-muted">{player.city}, {player.country}</td>
                    <td className="py-3 pr-4"><Badge tone="neutral">{player.mainGame}</Badge></td>
                    <td className="numeric py-3 pr-4 tabular-nums text-text">{formatNumber(player.stats.rankPoints)}</td>
                    <td className="py-3 text-muted">{player.teamIds.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanel>

      <AdminPanel
        title="Verification requests"
        subtitle="Text-proof references awaiting an organiser decision"
        action={<span className="chip border-line text-muted">{requests.length} pending</span>}
      >
        <ActionMessage
          message={review.isSuccess ? 'Verification request reviewed.' : null}
          error={review.isError ? (review.error as Error).message : null}
        />
        {requests.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">No verification requests are pending.</p>
        ) : (
          <ul className="divide-y divide-line">
            {requests.map((request) => (
              <li key={request.id} className="grid gap-4 py-4 lg:grid-cols-[1.2fr_2fr_auto]" data-verification-request={request.id}>
                <div>
                  <p className="text-xs font-semibold text-text">@{handleFor(request.playerId)}</p>
                  <p className="text-[11px] text-muted">Submitted {formatDate(request.submittedAt)}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                  <p className="text-xs leading-relaxed text-text">{request.proofNote}</p>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted">Review note</span>
                    <input
                      className="field rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
                      value={notes[request.id] ?? ''}
                      onChange={(event) => setNotes({ ...notes, [request.id]: event.target.value })}
                    />
                  </label>
                </div>
                <div className="flex items-start gap-2">
                  <Button
                    size="sm"
                    disabled={!notes[request.id]?.trim() || review.isPending}
                    onClick={() => review.mutate({ id: request.id, decision: 'approved' })}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={!notes[request.id]?.trim() || review.isPending}
                    onClick={() => review.mutate({ id: request.id, decision: 'rejected' })}
                  >
                    Reject
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AdminPanel>
    </div>
  )
}
