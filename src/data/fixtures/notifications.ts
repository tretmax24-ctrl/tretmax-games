import type { AppNotification, ActivityItem } from '@/types'

export const notifications: AppNotification[] = [
  {
    id: 'n_1',
    type: 'match',
    title: 'Match starting soon',
    body: 'Phantom Squad vs Vortex Gaming — Upper Bracket Final in 45 minutes.',
    createdAt: '2026-11-20T09:15:00Z',
    read: false,
  },
  {
    id: 'n_2',
    type: 'checkin',
    title: 'Check-in closes in 2h',
    body: 'Confirm your spot for the Volt Kraken Clash before 18:00.',
    createdAt: '2026-11-20T07:40:00Z',
    read: false,
  },
  {
    id: 'n_3',
    type: 'result',
    title: 'Result recorded',
    body: 'Your 2–1 victory over Nova Collective has been verified.',
    createdAt: '2026-11-19T16:20:00Z',
    read: false,
  },
  {
    id: 'n_4',
    type: 'team',
    title: 'Team invitation',
    body: 'GrandMasterX invited you to join Vortex Gaming.',
    createdAt: '2026-11-19T12:05:00Z',
    read: true,
  },
  {
    id: 'n_7',
    type: 'invitation',
    title: 'Team invitation awaiting response',
    body: 'GrandMasterX invited you to join Vortex Gaming. Accept or decline to update your roster.',
    createdAt: '2026-11-21T09:00:00Z',
    read: false,
    invitationId: 'inv_fixture',
  },
  {
    id: 'n_5',
    type: 'announcement',
    title: 'Ranked season is live',
    body: 'New formats, fresh milestones and an expanded leaderboard.',
    createdAt: '2026-11-18T08:00:00Z',
    read: true,
  },
  {
    id: 'n_6',
    type: 'bracket',
    title: 'Bracket updated',
    body: 'Round of 8 matchups are now available for Kampala Open.',
    createdAt: '2026-11-17T14:30:00Z',
    read: true,
  },
]

export const activity: ActivityItem[] = [
  {
    id: 'act_1',
    type: 'result',
    title: 'Match won 2–1',
    detail: 'Kraken Clash · Upper Bracket',
    at: '2026-11-19T16:20:00Z',
  },
  {
    id: 'act_2',
    type: 'registration',
    title: 'Registered for Kampala Open',
    detail: 'Call of Duty: Mobile · Solo',
    at: '2026-11-17T10:12:00Z',
  },
  {
    id: 'act_3',
    type: 'rank',
    title: 'Ranked up to Master',
    detail: '3,120 rank points',
    at: '2026-11-15T19:44:00Z',
  },
  {
    id: 'act_4',
    type: 'achievement',
    title: 'Unlocked "Champion"',
    detail: 'Won a premium tournament',
    at: '2026-11-12T13:00:00Z',
  },
]
