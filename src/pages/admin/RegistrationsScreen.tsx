import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, Users } from 'lucide-react'
import { repository } from '@/data'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { ActionMessage, DemoNote } from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState } from '@/components/ui/primitives'
import { useAdminInvalidate } from './useAdminInvalidate'

export function RegistrationsScreen() {
  const invalidate = useAdminInvalidate()
  const { data: tournaments } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const [selectedId, setSelectedId] = useState<string>('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const selected = tournaments?.find((item) => item.id === selectedId) ?? tournaments?.[0]
  const playerMap = Object.fromEntries((players ?? []).map((player) => [player.id, player]))

  const checkInMutation = useMutation({
    mutationFn: ({ tournamentId, playerId }: { tournamentId: string; playerId: string }) =>
      repository.adminCheckIn(tournamentId, playerId),
    onSuccess: () => {
      invalidate()
      setError(null)
      setMessage('Check-in confirmed and player notified.')
    },
    onError: (err: Error) => setError(err.message),
  })

  if (!selected) {
    return (
      <div data-admin-screen="registrations">
        <EmptyState title="No tournaments yet" description="Create one from the Tournaments tab to manage registrations." />
      </div>
    )
  }

  const checkedIn = selected.checkedInPlayerIds.length
  const pendingCheckIn = Math.max(0, selected.registeredPlayerIds.length - checkedIn)
  const needle = search.trim().toLowerCase()
  const visibleParticipants = selected.registeredPlayerIds.filter((id) => {
    const player = playerMap[id]
    const haystack = `${player?.handle ?? ''} ${id} ${player?.city ?? ''}`.toLowerCase()
    return haystack.includes(needle)
  })

  return (
    <div className="space-y-6" data-admin-screen="registrations">
      <DemoNote>
        {modeNote(
          'The participant list combines sample entries with registrations made in this browser. Confirming check-in here writes to local state and creates a demo notification.',
          'The participant list comes from Supabase registration and check-in rows. Confirming check-in here writes to Supabase and is checked against tournament rules on the server.',
        )}
      </DemoNote>

      <div className="glass-gradient flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-aqua/15 text-aqua"><Users className="h-5 w-5" /></span>
          <div>
            <label htmlFor="admin-event-select" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">Selected event</label>
            <select
              id="admin-event-select"
              className="mt-1 max-w-xs rounded-lg border border-white/10 bg-ink-900 px-3 py-1.5 text-sm font-semibold text-white focus:border-volt/50 focus:outline-none"
              value={selected.id}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {tournaments?.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <span className="chip" data-admin-stat>{selected.registeredPlayerIds.length} registered</span>
          <span className="chip border-aqua/30 text-aqua" data-admin-stat>{checkedIn} checked in</span>
          <span className="chip border-ember/30 text-ember" data-admin-stat>{pendingCheckIn} pending</span>
        </div>
      </div>

      <ActionMessage message={message} error={error} />

      <div className="glass overflow-hidden">
        <div className="border-b border-white/[0.08] px-5 py-4">
          <h3 className="font-display text-base font-bold text-white">Participant check-in</h3>
          <p className="mt-0.5 text-[11px] text-white/40">{selected.title}</p>
        </div>
        <div className="border-b border-white/[0.08] px-5 py-4">
          <label htmlFor="admin-participant-search" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">Search participants</label>
          <input
            id="admin-participant-search"
            className="mt-1.5 max-w-sm field"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Handle, player ID or city"
          />
        </div>
        {selected.registeredPlayerIds.length === 0 ? (
          <div className="p-8"><EmptyState title="No registrations yet" description="Players who register from the player view will appear here." /></div>
        ) : visibleParticipants.length === 0 ? (
          <div className="p-8"><EmptyState title="No participants match" description="Try a different search term." /></div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {visibleParticipants.map((id) => {
              const player = playerMap[id]
              const isCheckedIn = selected.checkedInPlayerIds.includes(id)
              return (
                <div key={id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl text-xs font-bold text-white" style={{ background: player?.avatarGradient ?? 'var(--aurora)' }}>
                      {(player?.handle ?? id).slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">@{player?.handle ?? id}</p>
                      <p className="text-[10px] text-white/35">{player?.city ?? 'Uganda'} · {id}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {isCheckedIn ? (
                      <Badge tone="aqua" dot>Checked in</Badge>
                    ) : (
                      <>
                        <Badge tone="ember">Awaiting check-in</Badge>
                        <Button
                          size="sm"
                          variant="outline-volt"
                          loading={checkInMutation.isPending}
                          onClick={() => {
                            setMessage(null)
                            checkInMutation.mutate({ tournamentId: selected.id, playerId: id })
                          }}
                        >
                          <Check className="h-3.5 w-3.5" /> Confirm
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
