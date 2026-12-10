import { beforeEach, describe, expect, it } from 'vitest'
import { mockRepository } from '@/data/mockRepository'
import type { ApprovalRequest } from '@/types'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'

const resetWorkspace = () => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'admin' }))
}

const patchState = (value: Record<string, unknown>) =>
  localStorage.setItem(STATE_KEY, JSON.stringify(value))

const readState = (): Record<string, any> => JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}')

const requestDeletion = async (): Promise<ApprovalRequest> => mockRepository.createApprovalRequest({
  action: 'tournament-deletion',
  targetRef: 't_kraken',
  detail: 'Volt Kraken Clash',
  requestedBy: 'p_you',
})

describe('owner approvals', () => {
  beforeEach(resetWorkspace)

  it('creates a pending request and appends an audit entry', async () => {
    const request = await requestDeletion()

    expect(request).toMatchObject({
      action: 'tournament-deletion',
      targetRef: 't_kraken',
      detail: 'Volt Kraken Clash',
      requestedBy: 'p_you',
      status: 'pending',
    })
    expect(request.id).toMatch(/^apr_/)
    expect(Date.parse(request.createdAt)).toBeGreaterThan(0)
    expect((await mockRepository.getApprovalRequests('pending')).map((item) => item.id)).toContain(request.id)
    expect((await mockRepository.getAdminAudit()).find((entry) => entry.action === 'Approval requested')?.detail)
      .toContain(request.id)
  })

  it('rejects duplicate pending requests for the same action and target', async () => {
    await requestDeletion()

    await expect(requestDeletion()).rejects.toThrow('A pending request already exists for this action and target')
    expect((await mockRepository.getApprovalRequests('pending'))).toHaveLength(1)
  })

  it('allows a new request after the previous one was rejected', async () => {
    const first = await requestDeletion()
    await mockRepository.decideApprovalRequest(first.id, 'rejected', 'Wrong event', 'p_owner')

    const second = await requestDeletion()

    expect(second.id).not.toBe(first.id)
  })

  it('records an approval decision with owner, timestamp and note', async () => {
    const request = await requestDeletion()

    const decided = await mockRepository.decideApprovalRequest(request.id, 'approved', 'Confirmed with organisers', 'p_owner')

    expect(decided.status).toBe('approved')
    expect(decided.decidedBy).toBe('p_owner')
    expect(decided.decisionNote).toBe('Confirmed with organisers')
    expect(Date.parse(decided.decidedAt!)).toBeGreaterThan(0)
    expect((await mockRepository.getAdminAudit()).some((entry) =>
      entry.action === 'Approval approved' && entry.detail.includes(request.id))).toBe(true)
  })

  it('requires a note for rejection and refuses decisions on settled requests', async () => {
    const request = await requestDeletion()
    await expect(mockRepository.decideApprovalRequest(request.id, 'rejected', '   ', 'p_owner'))
      .rejects.toThrow('Add a decision note before rejecting')

    await mockRepository.decideApprovalRequest(request.id, 'approved', 'OK', 'p_owner')
    await expect(mockRepository.decideApprovalRequest(request.id, 'rejected', 'Changed my mind', 'p_owner'))
      .rejects.toThrow('Only pending requests can be decided')
    await expect(mockRepository.decideApprovalRequest('apr_missing', 'approved', 'OK', 'p_owner'))
      .rejects.toThrow('Approval request not found')
  })

  it('requires a matching approved deletion request before deleting', async () => {
    await expect(mockRepository.deleteTournamentAsOwner('t_kraken', 'apr_missing'))
      .rejects.toThrow('An approved tournament-deletion request is required')

    const pending = await requestDeletion()
    await expect(mockRepository.deleteTournamentAsOwner('t_kraken', pending.id))
      .rejects.toThrow('An approved tournament-deletion request is required')

    await mockRepository.decideApprovalRequest(pending.id, 'approved', 'OK', 'p_owner')
    await expect(mockRepository.deleteTournamentAsOwner('t_other', pending.id))
      .rejects.toThrow('Approval target does not match this tournament')
    await expect(mockRepository.deleteTournamentAsOwner('t_kraken', 'apr_other'))
      .rejects.toThrow('An approved tournament-deletion request is required')
  })

  it('deletes all non-cascade dependants with an OLD-based audit and keeps audit and approval history', async () => {
    patchState({
      registrations: { t_kraken: ['p_a'] },
      checkIns: { t_kraken: ['p_a'] },
      matches: [{ id: 'm_1', tournamentId: 't_kraken', tournamentTitle: 'Volt Kraken Clash' }],
      roomAssignments: [{ id: 'room_1', tournamentId: 't_kraken', scope: 'tournament' }],
      checkInReceipts: [{ id: 'rcpt_1', tournamentId: 't_kraken', playerId: 'p_a' }],
      scheduledReminders: [{ id: 'rem_1', tournamentId: 't_kraken', playerId: 'p_a' }],
      registrationRecords: [{ id: 'rr_1', tournamentId: 't_kraken', playerId: 'p_a', status: 'registered' }],
      standingSnapshots: [{ id: 'snap_1', tournamentId: 't_kraken', title: 'Volt Kraken Clash', standings: [] }],
      submissions: [{ id: 'rs_1', tournamentId: 't_kraken', tournamentTitle: 'Volt Kraken Clash' }],
      disputes: [{ id: 'd_1', tournamentId: 't_kraken', tournamentTitle: 'Volt Kraken Clash' }],
      audit: [{ id: 'au_existing', at: '2026-11-20T00:00:00Z', actor: 'System', action: 'Dispute opened', target: 't_kraken', detail: 'kept', tone: 'ember' }],
    })
    const request = await requestDeletion()
    await mockRepository.decideApprovalRequest(request.id, 'approved', 'OK', 'p_owner')
    const auditBefore = (await mockRepository.getAdminAudit()).length

    await mockRepository.deleteTournamentAsOwner('t_kraken', request.id)

    const state = readState()
    expect(state.deletedTournamentIds).toContain('t_kraken')
    expect(await mockRepository.getTournament('t_kraken')).toBeUndefined()
    expect(state.registrations.t_kraken).toBeUndefined()
    expect(state.checkIns.t_kraken).toBeUndefined()
    expect(state.matches).toEqual([])
    expect(state.roomAssignments).toEqual([])
    expect(state.checkInReceipts).toEqual([])
    expect(state.scheduledReminders).toEqual([])
    expect(state.registrationRecords).toEqual([])
    expect(state.standingSnapshots).toEqual([])
    expect(state.submissions).toEqual([])
    expect(state.disputes).toEqual([])
    expect(state.audit.some((entry: { id: string }) => entry.id === 'au_existing')).toBe(true)
    expect(state.approvalRequests.some((item: ApprovalRequest) => item.id === request.id)).toBe(true)
    const audit = await mockRepository.getAdminAudit()
    expect(audit.length).toBeGreaterThan(auditBefore)
    const deletion = audit.find((entry) => entry.action === 'Tournament deleted')
    expect(deletion?.target).toBe('t_kraken')
    expect(deletion?.detail).toContain('Volt Kraken Clash')
  })
})
