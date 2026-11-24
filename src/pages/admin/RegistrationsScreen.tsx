import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, Users } from 'lucide-react'
import { repository } from '@/data'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { ActionMessage, ControlNote } from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState, ErrorState } from '@/components/ui/primitives'
import { useAdminInvalidate } from './useAdminInvalidate'
import type { RegistrationRecord } from '@/types'

const download = (csv: string, filename: string) => {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function RegistrationsScreen() {
  const invalidate = useAdminInvalidate()
  const { data: tournaments } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const [selectedId, setSelectedId] = useState<string>('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [addPlayerId, setAddPlayerId] = useState('')
  const [overrideCapacity, setOverrideCapacity] = useState(false)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [checkedIds, setCheckedIds] = useState<string[]>([])
  const [confirmBulk, setConfirmBulk] = useState(false)

  const selected = tournaments?.find((item) => item.id === selectedId) ?? tournaments?.[0]
  const playerMap = Object.fromEntries((players ?? []).map((player) => [player.id, player]))
  const { data: records, isError, refetch } = useQuery({
    queryKey: queryKeys.registrations(selected?.id ?? ''),
    queryFn: () => repository.getRegistrations(selected!.id),
    enabled: Boolean(selected),
  })

  const act = (text: string) => {
    invalidate()
    setError(null)
    setMessage(text)
  }
  const fail = (err: Error) => {
    setMessage(null)
    setError(err.message)
  }

  const addMutation = useMutation({
    mutationFn: (playerId: string) => repository.adminAddRegistration(selected!.id, playerId, { overrideCapacity }),
    onSuccess: (tournament) => {
      act(`${playerMap[addPlayerId]?.handle ?? addPlayerId} added to ${tournament.title}.`)
      setAddPlayerId('')
      setOverrideCapacity(false)
    },
    onError: fail,
  })
  const removeMutation = useMutation({
    mutationFn: ({ playerId, reason }: { playerId: string; reason: string }) =>
      repository.adminRemoveRegistration(selected!.id, playerId, reason),
    onSuccess: () => act('Registration removed and waitlist updated.'),
    onError: fail,
  })
  const promoteMutation = useMutation({
    mutationFn: (playerId: string) => repository.promoteRegistration(selected!.id, playerId),
    onSuccess: () => act('Waitlist promotion recorded.'),
    onError: fail,
  })
  const checkInMutation = useMutation({
    mutationFn: ({ tournamentId, playerId }: { tournamentId: string; playerId: string }) =>
      repository.adminCheckIn(tournamentId, playerId),
    onSuccess: () => act('Check-in confirmed and player notified.'),
    onError: fail,
  })
  const bulkMutation = useMutation({
    mutationFn: (playerIds: string[]) => repository.bulkCheckIn(selected!.id, playerIds),
    onSuccess: () => {
      act('Selected players checked in.')
      setCheckedIds([])
      setConfirmBulk(false)
    },
    onError: fail,
  })

  if (!selected) {
    return (
      <div data-admin-screen="registrations">
        <EmptyState title="No tournaments yet" description="Create one from the Tournaments tab to manage registrations." />
      </div>
    )
  }

  if (isError) {
    return (
      <div data-admin-screen="registrations">
        <ErrorState message="Registrations could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  const active = (records ?? []).filter((row) => ['registered', 'waitlisted'].includes(row.status))
  const registered = active.filter((row) => row.status === 'registered')
  const waitlisted = active.filter((row) => row.status === 'waitlisted')
  const checkedIn = selected.checkedInPlayerIds.length
  const pendingCheckIn = Math.max(0, registered.length - checkedIn)
  const needle = search.trim().toLowerCase()
  const matchesSearch = (row: RegistrationRecord) => {
    const player = playerMap[row.playerId]
    return `${player?.handle ?? ''} ${row.playerId} ${player?.city ?? ''}`.toLowerCase().includes(needle)
  }
  const visibleParticipants = registered.filter(matchesSearch)
  const availablePlayers = (players ?? []).filter((player) => !active.some((row) => row.playerId === player.id))
  const toggleChecked = (playerId: string) =>
    setCheckedIds((current) => current.includes(playerId) ? current.filter((id) => id !== playerId) : [...current, playerId])

  return (
    <div className="space-y-6" data-admin-screen="registrations">
      <ControlNote>
        {modeNote(
          'Entry changes update this local workspace and notify affected players.',
          'Entry changes write to Supabase and notify affected players.',
        )}
      </ControlNote>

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
          <span className="chip" data-admin-stat>{registered.length} registered</span>
          <span className="chip border-aqua/30 text-aqua" data-admin-stat>{checkedIn} checked in</span>
          <span className="chip border-ember/30 text-ember" data-admin-stat>{pendingCheckIn} pending</span>
          <span className="chip border-violet/30 text-violet" data-admin-stat>{waitlisted.length} waitlisted</span>
        </div>
      </div>

      <ActionMessage message={message} error={error} />
      <p role="status" aria-live="polite" className="sr-only">{message ?? error ?? ''}</p>

      <div className="glass overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-white/[0.08] px-5 py-4">
          <div>
            <label htmlFor="admin-add-player" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">Add player</label>
            <select
              id="admin-add-player"
              className="field mt-1 min-w-[200px]"
              value={addPlayerId}
              onChange={(event) => setAddPlayerId(event.target.value)}
            >
              <option value="">Select a player</option>
              {availablePlayers.map((player) => <option key={player.id} value={player.id}>@{player.handle}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 pb-2 text-xs text-white/70">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#C6FF4A]"
              checked={overrideCapacity}
              onChange={(event) => setOverrideCapacity(event.target.checked)}
            />
            Override capacity
          </label>
          <Button
            size="sm"
            loading={addMutation.isPending}
            onClick={() => {
              if (!addPlayerId) return fail(new Error('Select a player to add'))
              setMessage(null)
              addMutation.mutate(addPlayerId)
            }}
          >
            Add registration
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={async () => {
            try { download(await repository.exportRegistrationsCsv(selected.id), `registrations-${selected.id}.csv`) }
            catch (err) { fail(err as Error) }
          }}>
            Export CSV
          </Button>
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

        <div className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-3">
          {confirmBulk ? (
            <div role="group" aria-label="Confirm bulk check-in" className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] text-white/70">
                Check in {checkedIds.length} selected player{checkedIds.length === 1 ? '' : 's'}?
              </span>
              <Button
                size="sm"
                variant="outline-volt"
                aria-label="Confirm check-in for selected players"
                loading={bulkMutation.isPending}
                disabled={checkedIds.length === 0}
                onClick={() => {
                  if (!checkedIds.length) return
                  setMessage(null)
                  setConfirmBulk(false)
                  bulkMutation.mutate(checkedIds)
                }}
              >
                Confirm
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Cancel check-in confirmation"
                disabled={bulkMutation.isPending}
                onClick={() => setConfirmBulk(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="outline-volt"
              loading={bulkMutation.isPending}
              onClick={() => {
                if (!checkedIds.length) return fail(new Error('Select at least one player'))
                setMessage(null)
                setConfirmBulk(true)
              }}
            >
              Check in selected
            </Button>
          )}
          <span className="text-[11px] text-white/40">{checkedIds.length} selected</span>
        </div>

        {visibleParticipants.length === 0 ? (
          <div className="p-8"><EmptyState title="No participants match" description="Try a different search term or add a registration." /></div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {visibleParticipants.map((row) => {
              const player = playerMap[row.playerId]
              const isCheckedIn = selected.checkedInPlayerIds.includes(row.playerId)
              return (
                <div key={row.playerId} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#C6FF4A]"
                      aria-label={`Select ${row.playerId} for check-in`}
                      checked={checkedIds.includes(row.playerId)}
                      onChange={() => toggleChecked(row.playerId)}
                    />
                    <span className="grid h-9 w-9 place-items-center rounded-xl text-xs font-bold text-white" style={{ background: player?.avatarGradient ?? 'var(--aurora)' }}>
                      {(player?.handle ?? row.playerId).slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">@{player?.handle ?? row.playerId}</p>
                      <p className="text-[10px] text-white/35">{player?.city ?? 'Uganda'} · {row.playerId}</p>
                    </div>
                    <Badge tone={row.status === 'waitlisted' ? 'violet' : 'aqua'}>{row.status === 'waitlisted' ? 'Waitlisted' : 'Registered'}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isCheckedIn ? (
                      <Badge tone="aqua" dot>Checked in</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline-volt"
                        loading={checkInMutation.isPending}
                        onClick={() => {
                          setMessage(null)
                          checkInMutation.mutate({ tournamentId: selected.id, playerId: row.playerId })
                        }}
                      >
                        <Check className="h-3.5 w-3.5" /> Confirm
                      </Button>
                    )}
                    <label className="sr-only" htmlFor={`removal-${row.playerId}`}>Removal reason</label>
                    <input
                      id={`removal-${row.playerId}`}
                      className="field max-w-[180px]"
                      placeholder="Removal reason"
                      value={reasons[row.playerId] ?? ''}
                      onChange={(event) => setReasons({ ...reasons, [row.playerId]: event.target.value })}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${row.playerId}`}
                      loading={removeMutation.isPending}
                      onClick={() => {
                        const reason = reasons[row.playerId]?.trim()
                        if (!reason) return fail(new Error('A removal reason is required.'))
                        setMessage(null)
                        removeMutation.mutate({ playerId: row.playerId, reason })
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="glass overflow-hidden">
        <div className="border-b border-white/[0.08] px-5 py-4">
          <h3 className="font-display text-base font-bold text-white">Waitlist</h3>
          <p className="mt-0.5 text-[11px] text-white/40">Oldest entry first when a seat opens.</p>
        </div>
        {waitlisted.length === 0 ? (
          <div className="p-6"><p className="text-xs text-white/40">No players are waitlisted for this event.</p></div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {waitlisted.map((row) => (
              <div key={row.playerId} className="flex items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-sm font-semibold text-white">@{playerMap[row.playerId]?.handle ?? row.playerId}</p>
                  <p className="text-[10px] text-white/35">{row.playerId} · requested {new Date(row.createdAt).toLocaleString()}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline-volt"
                  aria-label={`Promote ${row.playerId}`}
                  loading={promoteMutation.isPending}
                  onClick={() => {
                    setMessage(null)
                    promoteMutation.mutate(row.playerId)
                  }}
                >
                  Promote
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
