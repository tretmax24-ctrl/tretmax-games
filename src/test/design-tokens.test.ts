import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const css = readFileSync(path.join(repoRoot, 'src/index.css'), 'utf8')
const tailwindConfig = readFileSync(path.join(repoRoot, 'tailwind.config.js'), 'utf8')

describe('restrained esports design token contract', () => {
  it('removes glass, blur, glow, gradient-border and ambient decoration', () => {
    for (const forbidden of [
      'backdrop-filter',
      'blur(',
      'conic-gradient',
      'crystal-drift',
      'crystal-sheen',
      'scan-sweep',
      '.holo::after',
      '.glass-gradient::before',
    ]) {
      expect(css, `CSS should not contain ${forbidden}`).not.toContain(forbidden)
    }
  })

  it('keeps explicit transitions and the reduced-motion fallback', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
    expect(css).not.toMatch(/transition:\s*all/)
    expect(css).not.toContain('transition-all')
    expect(css).not.toContain('background-position')
  })

  it('maps Tailwind aliases to the restrained palette and drops decorative scales', () => {
    expect(tailwindConfig).toContain("alpha('var(--champagne)')")
    expect(tailwindConfig).toContain("alpha('var(--ice)')")
    expect(tailwindConfig).toContain("alpha('var(--danger)')")
    for (const forbidden of ['aurora:', 'sunset:', 'glow:', "'glow-violet'", "'glow-aqua'", "'glow-ember'"]) {
      expect(tailwindConfig, `Tailwind should not contain ${forbidden}`).not.toContain(forbidden)
    }
  })
})
