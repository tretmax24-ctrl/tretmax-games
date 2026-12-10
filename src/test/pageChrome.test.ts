import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

/** Every page/admin source file touched by the page-hierarchy refinement. */
const taskFiles = [
  'src/pages/LandingPage.tsx',
  'src/pages/GamesPage.tsx',
  'src/pages/TournamentsPage.tsx',
  'src/pages/LeaderboardsPage.tsx',
  'src/pages/AuthPage.tsx',
  'src/pages/DashboardPage.tsx',
  'src/pages/ProfilePage.tsx',
  'src/pages/TeamsPage.tsx',
  'src/pages/NotificationsPage.tsx',
  'src/pages/NotFoundPage.tsx',
  'src/pages/admin/AdminPage.tsx',
  'src/components/admin/AdminPrimitives.tsx',
  'src/components/admin/AnalyticsPanels.tsx',
]

/** Legacy decorations, oversized type, literal arrows and invented platform stats. */
const forbidden = [
  'ArenaLights',
  'CrystalScan',
  'Ticker',
  'CountUp',
  'gradient-text',
  'blur-[',
  'blur-',
  'backdrop-blur',
  'text-5xl',
  'sm:text-5xl',
  'text-6xl',
  'text-7xl',
  'text-8xl',
  '→',
  '←',
  '52,410',
  'Tournaments hosted',
  'UGX 84M',
  '99.2%',
]

describe('page-level chrome guard', () => {
  it('routes shared components through competition-control primitives', () => {
    const source = readFileSync(path.join(repoRoot, 'src/components/ui/primitives.tsx'), 'utf8')
    for (const className of ['panel', 'panel-tight', 'data-row', 'status-chip', 'progress-track']) {
      expect(source, `primitives should use ${className}`).toContain(className)
    }
  })

  for (const relativePath of taskFiles) {
    it(`${relativePath} has no legacy decorative chrome`, () => {
      const source = readFileSync(path.join(repoRoot, relativePath), 'utf8')
      for (const token of forbidden) {
        expect(source, `${relativePath} should not contain ${token}`).not.toContain(token)
      }
    })
  }
})
