import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const configSource = readFileSync(path.join(repoRoot, 'tailwind.config.js'), 'utf8')
const tokensCss = readFileSync(path.join(repoRoot, 'src/styles/design-tokens.css'), 'utf8')

interface TailwindConfig {
  theme: {
    extend: {
      colors: Record<string, string | Record<string, string>>
      fontFamily: Record<string, string[]>
      boxShadow: Record<string, string>
      borderRadius: Record<string, string>
    }
  }
}

// Evaluate the real config module body so the assertions inspect the effective
// theme rather than relying on brittle whole-file string matching.
function loadConfig(): TailwindConfig {
  const exportAt = configSource.indexOf('export default')
  expect(exportAt, 'tailwind.config.js must have an export default').toBeGreaterThanOrEqual(0)
  const body = configSource.slice(configSource.indexOf('{', exportAt))
  return new Function(`return (${body})`)() as TailwindConfig
}

const config = loadConfig()
const extend = config.theme.extend

function color(path: string): string {
  const [group, key] = path.split('.')
  const entry = extend.colors[group]
  const value = typeof entry === 'string' ? entry : entry?.[key ?? 'DEFAULT']
  expect(value, `missing colour alias ${path}`).toBeTruthy()
  return value as string
}

const canonicalColors: Record<string, string> = {
  canvas: '--canvas',
  panel: '--panel',
  'surface.DEFAULT': '--surface',
  'surface.raised': '--surface-raised',
  elevated: '--elevated',
  line: '--line',
  text: '--text',
  muted: '--muted',
  accent: '--accent',
  'accent-dim': '--accent-dim',
  'accent-alt': '--accent-alt',
  success: '--success',
  warning: '--warning',
  danger: '--danger',
  info: '--info',
}

// Legacy utility names must keep working, but resolve through the token sheet
// instead of carrying a second hard-coded palette.
const legacyColors: Record<string, string> = {
  'obsidian.950': '--canvas',
  'ink.950': '--canvas',
  volt: '--volt',
  aqua: '--aqua',
  ember: '--ember',
  champagne: '--champagne',
  ice: '--ice',
  violet: '--violet',
  magenta: '--magenta',
  coral: '--danger',
}

const oldPaletteLiterals = [
  '#070a0f',
  '#0d131c',
  '#121a25',
  '#202a38',
  '#edf1f6',
  '#9aa6b8',
  '#d8c3a0',
  '#e9d8b8',
  '#15120d',
  '#5fd1a1',
  '#e5b567',
  '#f0777b',
  '#7bafd4',
]

describe('tailwind utilities map to design tokens', () => {
  it('contains no old obsidian/champagne palette literal', () => {
    const source = configSource.toLowerCase()
    for (const literal of oldPaletteLiterals) {
      expect(source, `tailwind.config.js must not hard-code ${literal}`).not.toContain(literal)
    }
    expect(source, 'Tailwind must not reference the Oxanium display font').not.toContain('oxanium')
  })

  it('maps canonical and legacy colour aliases to var(--token)', () => {
    for (const [alias, token] of Object.entries({ ...canonicalColors, ...legacyColors })) {
      expect(color(alias), `${alias} should resolve to var(${token})`).toBe(`var(${token})`)
    }
  })

  it('keeps the nested alias structure that existing components rely on', () => {
    for (const group of ['surface', 'text', 'accent', 'obsidian', 'ink']) {
      expect(typeof extend.colors[group], `${group} must stay a nested alias group`).toBe('object')
    }
    for (const shade of ['950', '900', '800', '700', '600']) {
      expect(color(`obsidian.${shade}`), `obsidian.${shade} must survive`).toMatch(/^var\(--/)
      expect(color(`ink.${shade}`), `ink.${shade} must survive`).toMatch(/^var\(--/)
    }
    expect(color('accent.strong')).toBe('var(--accent-strong)')
    expect(color('accent.ink')).toBe('var(--accent-ink)')
    expect(color('text.muted')).toBe('var(--text-muted)')
  })

  it('drives both display and UI fonts from the token sheet', () => {
    for (const [family, token] of [
      ['display', '--display'],
      ['ui', '--font-ui'],
    ] as const) {
      expect(extend.fontFamily[family], `${family} should use var(${token})`).toContain(`var(${token})`)
    }
    expect(extend.fontFamily.display.join(' ').toLowerCase()).not.toContain('oxanium')
    expect(extend.fontFamily.display[0]).not.toMatch(/oxanium/i)
  })

  it('maps shadows and the radius scale to their CSS variables', () => {
    expect(extend.boxShadow.panel).toBe('var(--shadow-panel)')
    expect(extend.boxShadow.dialog).toBe('var(--shadow-dialog)')

    for (const key of ['sm', 'DEFAULT', 'md', 'lg', 'xl', '2xl', '3xl']) {
      expect(extend.borderRadius[key], `borderRadius.${key} must use a token`).toMatch(/^var\(--r[1-6]\)$/)
    }
    for (let step = 1; step <= 6; step += 1) {
      expect(extend.borderRadius[`r${step}`]).toBe(`var(--r${step})`)
    }
    for (const value of Object.values(extend.borderRadius)) {
      expect(value, `radius value ${value} must not invent a new radius`).toMatch(/^var\(--r[1-6]\)$/)
    }
  })

  it('only references tokens that the token sheet actually defines', () => {
    const references = Array.from(configSource.matchAll(/var\((--[\w-]+)\)/g), (match) => match[1])
    expect(references.length).toBeGreaterThan(0)
    for (const token of references) {
      expect(tokensCss, `${token} must be defined in design-tokens.css`).toContain(`${token}:`)
    }
  })
})
