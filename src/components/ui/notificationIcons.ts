import {
  ChartNoAxesColumn,
  CircleCheck,
  Clock3,
  GitBranch,
  Megaphone,
  Scale,
  Target,
  Trophy,
  Users,
  UserRoundPlus,
  BellRing,
  BadgeCheck,
  type LucideIcon,
} from 'lucide-react'
import type { AppNotification } from '@/types'

export type NotificationTone = 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export const notificationIcons: Record<AppNotification['type'], LucideIcon> = {
  tournament: Trophy,
  registration: CircleCheck,
  match: Target,
  checkin: Clock3,
  bracket: GitBranch,
  result: ChartNoAxesColumn,
  team: Users,
  invitation: UserRoundPlus,
  dispute: Scale,
  announcement: Megaphone,
  reminder: BellRing,
  verification: BadgeCheck,
}

export const notificationTones: Record<AppNotification['type'], NotificationTone> = {
  tournament: 'accent',
  registration: 'success',
  match: 'info',
  checkin: 'warning',
  bracket: 'accent',
  result: 'info',
  team: 'info',
  invitation: 'accent',
  dispute: 'warning',
  announcement: 'accent',
  reminder: 'warning',
  verification: 'success',
}
