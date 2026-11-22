import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const css = readFileSync(path.join(repoRoot, 'src/index.css'), 'utf8')
const tailwindConfig = readFileSync(path.join(repoRoot, 'tailwind.config.js'), 'utf8')
const html = readFileSync(path.join(repoRoot, 'index.html'), 'utf8')

const tokens: Record<string, string> = {
  canvas: '#070a0f',
  surface: '#0d131c',
  'surface-raised': '#121a25',
  raised: '#131b26',
  border: '#202a38',
  line: '#202a38',
  text: '#edf1f6',
  muted: '#9aa6b8',
  accent: '#d8c3a0',
  'accent-strong': '#e9d8b8',
  'accent-ink': '#15120d',
  success: '#5fd1a1',
  warning: '#e5b567',
  danger: '#f0777b',
  info: '#7bafd4',
}

describe('restrained esports design token contract', () => {
  it('defines the restrained palette in :root', () => {
    expect(css).toContain(':root')
    for (const [name, value] of Object.entries(tokens)) {
      expect(css).toContain(`--${name}: ${value};`)
    }
  })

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
    expect(tailwindConfig).toContain("champagne: '#d8c3a0'")
    expect(tailwindConfig).toContain("ice: '#7bafd4'")
    expect(tailwindConfig).toContain("coral: '#f0777b'")
    for (const forbidden of ['aurora:', 'sunset:', 'glow:', "'glow-violet'", "'glow-aqua'", "'glow-ember'"]) {
      expect(tailwindConfig, `Tailwind should not contain ${forbidden}`).not.toContain(forbidden)
    }
  })

  it('sets the restrained canvas theme color', () => {
    expect(html).toContain('content="#070a0f"')
  })
})
