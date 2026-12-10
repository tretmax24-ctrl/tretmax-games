import { toCsv } from '@/lib/scheduling'
import type { AuditEntry, AuditFilter } from '@/types'

export const AUDIT_CSV_HEADERS = ['id', 'at', 'actor', 'action', 'target', 'detail', 'tone']

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const END_OF_DAY_MS = 24 * 60 * 60 * 1000 - 1

/** Date-only bounds cover the full UTC day; explicit instants are compared as-is. */
const bound = (value: string | undefined, end: boolean): number | undefined => {
  if (!value) return undefined
  const parsed = Date.parse(DATE_ONLY.test(value) ? `${value}T00:00:00.000Z` : value)
  return Number.isFinite(parsed) ? (end && DATE_ONLY.test(value) ? parsed + END_OF_DAY_MS : parsed) : undefined
}

/** Read-only filtering: the caller's audit rows are never changed. */
export function filterAudit(entries: AuditEntry[], filter: AuditFilter): AuditEntry[] {
  const from = bound(filter.from, false)
  const to = bound(filter.to, true)
  return entries.filter((entry) => {
    const at = Date.parse(entry.at)
    if (from !== undefined && (!Number.isFinite(at) || at < from)) return false
    if (to !== undefined && (!Number.isFinite(at) || at > to)) return false
    if (filter.actor !== undefined && entry.actor !== filter.actor) return false
    if (filter.action !== undefined && entry.action !== filter.action) return false
    return true
  })
}

export function auditToCsv(entries: AuditEntry[]): string {
  return toCsv(entries.map((entry) => ({
    id: entry.id,
    at: entry.at,
    actor: entry.actor,
    action: entry.action,
    target: entry.target,
    detail: entry.detail,
    tone: entry.tone,
  })), AUDIT_CSV_HEADERS)
}

export function auditToJson(entries: AuditEntry[]): string {
  return JSON.stringify(entries, null, 2)
}
