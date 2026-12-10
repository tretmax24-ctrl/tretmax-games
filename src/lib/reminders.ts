import type { Repository } from '@/data/repository'
import type { ReminderType } from '@/types'

export const reminderLabels: Record<ReminderType, string> = {
  'checkin-opens': 'Check-in opens',
  'checkin-closes': 'Check-in closes',
  'match-start': 'Match start',
  'registration-deadline': 'Registration deadline',
}

type ReminderTickRepository = Pick<
  Repository,
  'getDueReminders' | 'createNotification' | 'markReminderSent'
>

/**
 * One local-tab tick. Supabase mode still processes due rows from the open tab;
 * no network scheduler, pg_cron job or Edge Function is configured in this release.
 */
export async function runLocalReminderTick(
  repository: ReminderTickRepository,
  nowIso?: string,
): Promise<number> {
  const due = await repository.getDueReminders(nowIso)
  let delivered = 0
  for (const reminder of due) {
    const label = reminderLabels[reminder.type]
    try {
      await repository.createNotification({
        playerId: reminder.playerId,
        type: 'reminder',
        title: `${label} reminder`,
        body: `${label} for ${reminder.tournamentId}${reminder.matchId ? ` (${reminder.matchId})` : ''} is due now.`,
      })
      await repository.markReminderSent(reminder.id)
      delivered += 1
    } catch {
      // One failed delivery must not stop later reminders in the same tick.
    }
  }
  return delivered
}
