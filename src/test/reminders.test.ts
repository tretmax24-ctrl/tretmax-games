import { beforeEach, describe, expect, it, vi } from 'vitest'
import { demoPlayerId, loadState, mockRepository, saveState } from '@/data/mockRepository'
import { runLocalReminderTick } from '@/lib/reminders'
import type { ReminderType, ScheduledReminder } from '@/types'

const PLAYER = 'p_3'
const TOURNAMENT_ID = 't_kraken'
const SESSION_KEY = 'tretmax:auth:v1'
const REMINDER_TYPES: ReminderType[] = ['checkin-opens', 'checkin-closes', 'match-start', 'registration-deadline']

const setSession = (playerId: string, role: 'admin' | 'player' = 'player') => {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ playerId, role }))
}

const seedTournament = () => {
  const state = loadState() as any
  state.registrations[TOURNAMENT_ID] = [PLAYER]
  state.checkIns[TOURNAMENT_ID] = []
  state.reminderPreferences = []
  state.scheduledReminders = []
  state.matches = [
    { id: 'm_a', tournamentId: TOURNAMENT_ID, tournamentTitle: 'Volt Kraken Clash', scheduledAt: '2026-11-23T10:00:00Z' },
  ]
  saveState(state)
}

beforeEach(() => {
  localStorage.clear()
  seedTournament()
  setSession(demoPlayerId, 'admin')
})

describe('reminder preferences (local workspace)', () => {
  it('defaults all four types to enabled', async () => {
    const preferences = await mockRepository.getReminderPreferences(PLAYER)

    expect(preferences.map((row) => row.type)).toEqual(REMINDER_TYPES)
    expect(preferences.every((row) => row.enabled)).toBe(true)
  })

  it('persists one row per player and type when updated', async () => {
    await mockRepository.setReminderPreference(PLAYER, 'match-start', false)
    await mockRepository.setReminderPreference(PLAYER, 'match-start', true)

    const preferences = await mockRepository.getReminderPreferences(PLAYER)
    expect(preferences.find((row) => row.type === 'match-start')?.enabled).toBe(true)
    expect(loadState().reminderPreferences).toHaveLength(1)
    expect(loadState().reminderPreferences[0]).toMatchObject({ playerId: PLAYER, type: 'match-start', enabled: true })
  })
})

describe('reminder scheduling (local workspace)', () => {
  it('schedules all four types from tournament timestamps and dedupes repeats', async () => {
    const first = await mockRepository.scheduleReminders(TOURNAMENT_ID)
    const second = await mockRepository.scheduleReminders(TOURNAMENT_ID)

    expect(second.map((row) => row.id)).toEqual(first.map((row) => row.id))
    expect(new Set(first.map((row) => row.id)).size).toBe(first.length)
    expect(first.map((row) => row.type).sort()).toEqual([
      'checkin-closes',
      'checkin-opens',
      'match-start',
      'registration-deadline',
    ].sort())
    expect(first.find((row) => row.type === 'match-start')?.matchId).toBe('m_a')
  })

  it('skips players whose preference is disabled', async () => {
    await mockRepository.setReminderPreference(PLAYER, 'match-start', false)

    const reminders = await mockRepository.scheduleReminders(TOURNAMENT_ID)

    expect(reminders.some((row) => row.type === 'match-start')).toBe(false)
    expect(reminders.some((row) => row.type === 'registration-deadline')).toBe(true)
  })

  it('filters due rows and marks them sent once', async () => {
    await mockRepository.scheduleReminders(TOURNAMENT_ID)
    const due = await mockRepository.getDueReminders('2026-12-31T00:00:00.000Z')
    expect(due.length).toBeGreaterThan(0)

    const first = due[0]
    const sent = await mockRepository.markReminderSent(first.id)
    expect(sent.status).toBe('sent')
    const again = await mockRepository.markReminderSent(first.id)
    expect(again).toEqual(sent)

    const remaining = await mockRepository.getDueReminders('2026-12-31T00:00:00.000Z')
    expect(remaining.some((row) => row.id === first.id)).toBe(false)
    expect(loadState().scheduledReminders.filter((row) => row.id === first.id)).toHaveLength(1)
    expect(loadState().audit.some((row: any) => row.detail?.includes(first.id))).toBe(true)
  })
})

describe('local tab reminder ticker', () => {
  it('notifies for due rows and marks them sent without a network call', async () => {
    const reminder: ScheduledReminder = {
      id: 'rem_1',
      type: 'checkin-opens',
      tournamentId: TOURNAMENT_ID,
      playerId: PLAYER,
      dueAt: '2026-11-20T18:00:00.000Z',
      status: 'pending',
      createdAt: '2026-11-19T18:00:00.000Z',
    }
    const getDueReminders = vi.fn().mockResolvedValue([reminder])
    const createNotification = vi.fn().mockResolvedValue({ id: 'n_rem' })
    const markReminderSent = vi.fn().mockResolvedValue({ ...reminder, status: 'sent' })
    const originalFetch = (globalThis as any).fetch
    const fetchMock = vi.fn()
    ;(globalThis as any).fetch = fetchMock

    const sent = await runLocalReminderTick({
      getDueReminders,
      createNotification,
      markReminderSent,
    } as any, '2026-11-20T18:01:00.000Z')

    expect(sent).toBe(1)
    expect(getDueReminders).toHaveBeenCalledWith('2026-11-20T18:01:00.000Z')
    expect(createNotification).toHaveBeenCalledWith(expect.objectContaining({
      playerId: PLAYER,
      type: 'reminder',
      title: expect.stringContaining('Check-in opens'),
      body: expect.stringContaining(TOURNAMENT_ID),
    }))
    expect(markReminderSent).toHaveBeenCalledWith('rem_1')
    expect(fetchMock).not.toHaveBeenCalled()
    ;(globalThis as any).fetch = originalFetch
  })
})
