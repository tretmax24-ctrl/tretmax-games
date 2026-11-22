import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const files = [
  'src/components/layout/AppShell.tsx',
  'src/pages/NotificationsPage.tsx',
  'src/components/cards/GameCard.tsx',
  'src/components/cards/TournamentCard.tsx',
  'src/components/matches/MatchCard.tsx',
]

const decorativeEmoji = ['🏆', '✅', '🎯', '⏰', '🌳', '📊', '👥', '📣']

describe('emoji-free UI chrome', () => {
  for (const relativePath of files) {
    it(`${relativePath} uses SVG icons instead of decorative glyphs`, () => {
      const source = readFileSync(path.join(repoRoot, relativePath), 'utf8')
      for (const emoji of decorativeEmoji) {
        expect(source, `${relativePath} should not contain ${emoji}`).not.toContain(emoji)
      }
      expect(source, `${relativePath} should not contain a literal right arrow`).not.toContain('→')
      expect(source, `${relativePath} should not contain a literal left arrow`).not.toContain('←')
    })
  }
})
