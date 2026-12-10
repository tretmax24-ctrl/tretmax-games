import { Circle, CircleDot, Crown, Crosshair, Flame, Swords, Target, Trophy } from 'lucide-react'

export const gameIcons: Record<string, typeof Crosshair> = {
  crosshair: Crosshair,
  target: Target,
  flame: Flame,
  trophy: Trophy,
  'circle-dot': CircleDot,
  circle: Circle,
  crown: Crown,
  swords: Swords,
}
