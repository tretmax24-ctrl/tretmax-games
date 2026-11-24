import { describe, expect, it } from 'vitest'
import type { AuditEntry } from '@/types'

const entries: AuditEntry[] = [
  {
    id: 'au_1', at: '2026-11-20T19:02:00.000Z', actor: 'System',
    action: 'Dispute opened', target: 'Volt Kraken Clash',
    detail: 'Score "mismatch" reported', tone: 'ember',
  },
  {
    id: 'au_2', at: '2026-11-20T18:42:00.000Z', actor: 'KampalaKid',
    action: 'Result submitted', target: 'Volt Kraken Clash',
    detail: '2–1', tone: 'violet',
  },
  {
    id: 'au_3', at: '2026-11-19T18:40:00.000Z', actor: 'Operations Admin',
    action: 'Dispute resolved', target: 'Blitz Masters Cup',
    detail: 'Closed', tone: 'volt',
  },
]

describe('audit export', () => {
  it('includes whole UTC date boundaries for date-only filters', async () => {
    const { filterAudit } = await import('@/lib/auditExport')
    const filtered = filterAudit(entries, { from: '2026-11-20', to: '2026-11-20' })

    expect(filtered.map((entry) => entry.id)).toEqual(['au_1', 'au_2'])
  })

  it('treats explicit UTC timestamps as inclusive bounds', async () => {
    const { filterAudit } = await import('@/lib/auditExport')

    expect(filterAudit(entries, { from: '2026-11-20T18:42:00.000Z' }).map((entry) => entry.id))
      .toEqual(['au_1', 'au_2'])
    expect(filterAudit(entries, { to: '2026-11-19T18:40:00.000Z' }).map((entry) => entry.id))
      .toEqual(['au_3'])
  })

  it('matches actor and action exactly when supplied', async () => {
    const { filterAudit } = await import('@/lib/auditExport')

    expect(filterAudit(entries, { actor: 'KampalaKid' }).map((entry) => entry.id)).toEqual(['au_2'])
    expect(filterAudit(entries, { action: 'Dispute opened' }).map((entry) => entry.id)).toEqual(['au_1'])
    expect(filterAudit(entries, { actor: 'Kampala', action: 'Dispute opened' })).toEqual([])
  })

  it('exports stable, quoted CSV with the required columns and never mutates the log', async () => {
    const { auditToCsv } = await import('@/lib/auditExport')
    const original = JSON.stringify(entries)
    const filtered = await filterAuditForCsv(entries)

    const csv = auditToCsv(filtered)

    expect(csv.split('\r\n')[0]).toBe('id,at,actor,action,target,detail,tone')
    expect(csv).toContain('"Score ""mismatch"" reported"')
    expect(csv.endsWith('\r\n')).toBe(true)
    expect(JSON.stringify(entries)).toBe(original)
  })

  it('exports pretty-printed JSON containing only the filtered rows', async () => {
    const { filterAudit, auditToJson } = await import('@/lib/auditExport')
    const filtered = filterAudit(entries, { action: 'Result submitted' })

    const json = auditToJson(filtered)

    expect(json).toBe(JSON.stringify(filtered, null, 2))
    expect(JSON.parse(json).map((entry: AuditEntry) => entry.id)).toEqual(['au_2'])
  })

  it('exports CSV headers even when no rows match', async () => {
    const { auditToCsv } = await import('@/lib/auditExport')

    expect(auditToCsv([])).toBe('id,at,actor,action,target,detail,tone\r\n')
  })
})

// Kept separate from the filter assertions so the immutability check covers the
// same array the CSV helper reads.
async function filterAuditForCsv(source: AuditEntry[]): Promise<AuditEntry[]> {
  const { filterAudit } = await import('@/lib/auditExport')
  return filterAudit(source, { from: '2026-11-20' })
}
