import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { formatDateTime } from '@/lib/utils'
import { PageTransition } from '@/components/motion/Motion'
import { Button, EmptyState, Panel } from '@/components/ui/primitives'
import { StandingsTable } from './TournamentsPage'

/**
 * Immutable public view of a published snapshot. Snapshots are created by the
 * manager-gated publish RPC; this route only reads them and exports CSV.
 */
export function StandingsPage() {
  const { snapshotId = '' } = useParams()
  const { data: snapshot, isLoading } = useQuery({
    queryKey: queryKeys.standingSnapshot(snapshotId),
    queryFn: () => repository.getStandingSnapshot(snapshotId),
    enabled: Boolean(snapshotId),
  })

  const downloadCsv = async () => {
    const csv = await repository.exportStandingsCsv(snapshotId)
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `standings-${snapshotId}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <PageTransition>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <Link to="/tournaments" className="mb-8 inline-flex items-center gap-2 text-xs text-muted transition hover:text-accent">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All tournaments
        </Link>
        {isLoading ? (
          <Panel className="p-8"><p className="text-sm text-muted">Loading standings…</p></Panel>
        ) : !snapshot ? (
          <EmptyState
            title="Standings not found"
            description="This published standings snapshot is unavailable. Check the link or return to tournaments."
          />
        ) : (
          <Panel className="p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-text">Published standings</h1>
                <p className="mt-2 text-sm text-muted">
                  {snapshot.title} · Published {formatDateTime(snapshot.publishedAt)}
                </p>
              </div>
              <Button size="sm" onClick={() => void downloadCsv()}>Export standings CSV</Button>
            </div>
            <div className="mt-6">
              <StandingsTable standings={snapshot.standings} showPrize />
            </div>
            <p className="mt-6 text-[11px] text-muted">
              Published by {snapshot.publishedBy}. Standings are immutable; publish a new version instead.
            </p>
          </Panel>
        )}
      </div>
    </PageTransition>
  )
}
