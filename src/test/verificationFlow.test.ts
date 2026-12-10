import { beforeEach, describe, expect, it } from 'vitest'
import { mockRepository } from '@/data/mockRepository'
import type { VerificationRequest } from '@/types'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'

const resetWorkspace = (role = 'player') => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role }))
}

const readState = (): Record<string, any> => JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}')

const submit = (playerId = 'p_you', proofNote = 'Student ID ref STD-42') =>
  mockRepository.submitVerificationRequest(playerId, proofNote)

describe('verification request flow', () => {
  beforeEach(() => resetWorkspace())

  it('submits one request with a text-only proof reference', async () => {
    const request: VerificationRequest = await submit()

    expect(request).toMatchObject({
      playerId: 'p_you',
      proofNote: 'Student ID ref STD-42',
      status: 'pending',
    })
    expect(request.id).toMatch(/^vr_/)
    expect(Date.parse(request.submittedAt)).toBeGreaterThan(0)
    expect((await mockRepository.getVerificationRequests('pending')).map((item) => item.id)).toContain(request.id)
  })

  it('rejects a second pending request and an empty proof note', async () => {
    await submit()

    await expect(submit('p_you', 'Another ref')).rejects.toThrow('A verification request is already pending')
    await expect(submit('p_you', '   ')).rejects.toThrow('Add a proof reference before submitting')
    expect(readState().verificationRequests).toHaveLength(1)
  })

  it('audits and notifies the player on submission', async () => {
    const request = await submit()

    const audit = await mockRepository.getAdminAudit()
    expect(audit.some((entry) => entry.action === 'Verification requested' && entry.detail.includes(request.id))).toBe(true)
    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => item.type === 'verification' && item.body.includes(request.id))).toBe(true)
  })

  it('approves a pending request and marks the player verified', async () => {
    const request = await submit()
    localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_owner', role: 'owner' }))

    const decided = await mockRepository.reviewVerificationRequest(
      request.id, 'approved', 'Reference confirmed', 'p_owner',
    )

    expect(decided).toMatchObject({ status: 'approved', reviewNote: 'Reference confirmed', reviewerId: 'p_owner' })
    expect(Date.parse(decided.reviewedAt!)).toBeGreaterThan(0)
    expect((await mockRepository.getPlayer('p_you'))?.verified).toBe(true)
    const audit = await mockRepository.getAdminAudit()
    expect(audit.some((entry) => entry.action === 'Verification approved' && entry.detail.includes(request.id))).toBe(true)
    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => item.type === 'verification' && /approved/i.test(item.body))).toBe(true)
  })

  it('requires a review note to reject a request', async () => {
    const request = await submit()
    localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_owner', role: 'admin' }))

    await expect(mockRepository.reviewVerificationRequest(request.id, 'rejected', '  ', 'p_owner'))
      .rejects.toThrow('Add a review note before deciding')
    expect((await mockRepository.getVerificationRequests()).find((item) => item.id === request.id)?.status)
      .toBe('pending')
  })

  it('does not allow a player to review a request through the seam', async () => {
    const request = await submit()

    await expect(mockRepository.reviewVerificationRequest(request.id, 'approved', 'OK', 'p_you'))
      .rejects.toThrow('Only an organiser can review verification requests')
    expect((await mockRepository.getVerificationRequests()).find((item) => item.id === request.id)?.status)
      .toBe('pending')
  })
})
