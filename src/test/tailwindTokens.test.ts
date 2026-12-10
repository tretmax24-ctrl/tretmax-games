import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import type { Config } from 'tailwindcss'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const configSource = readFileSync(path.join(repoRoot, 'tailwind.config.js'), 'utf8')
const tokensCss = readFileSync(path.join(repoRoot, 'src/styles/design-tokens.css'), 'utf8')

type AlphaOptions = { opacityValue?: string; opacityVariable?: string }
type ColorFn = (options: AlphaOptions) => string
type ColorValue = string | ColorFn

interface TailwindConfig {
  content: unknown
  theme: {
    extend: {
      colors: Record<string, ColorValue | Record<string, ColorValue>>
      fontFamily: Record<string, string[]>
      boxShadow: Record<string, string>
      borderRadius: Record<string, string>
    }
  }
}

// Evaluate the real config module body so the assertions inspect the effective
// theme rather than relying on brittle whole-file string matching. The module
// body includes the small alpha helper, so evaluate the whole source with the
// ESM export rewritten to a return.
function loadConfig(): TailwindConfig {
  const exportAt = configSource.indexOf('export default')
  expect(exportAt, 'tailwind.config.js must have an export default').toBeGreaterThanOrEqual(0)
  const moduleBody = configSource.replace('export default', 'return')
  return new Function(moduleBody)() as TailwindConfig
}

const config = loadConfig()
const extend = config.theme.extend

function color(path: string): ColorValue {
  const [group, key] = path.split('.')
  const entry = extend.colors[group]
  const value =
    typeof entry === 'string' || typeof entry === 'function' ? entry : entry?.[key ?? 'DEFAULT']
  expect(value, `missing colour alias ${path}`).toBeTruthy()
  return value as ColorValue
}

function solid(value: ColorValue): string {
  return typeof value === 'function' ? value({}) : value
}

function withAlpha(value: ColorValue, opacity: string): string {
  expect(typeof value, 'colour value must be alpha-capable').toBe('function')
  return (value as ColorFn)({ opacityValue: opacity })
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

  it('maps canonical and legacy colour aliases to alpha-capable token colours', () => {
    for (const [alias, token] of Object.entries({ ...canonicalColors, ...legacyColors })) {
      const value = color(alias)
      expect(solid(value), `${alias} should resolve to var(${token})`).toBe(`var(${token})`)
      expect(withAlpha(value, '0.4'), `${alias} should emit an alpha /40 colour`).toBe(
        `color-mix(in srgb, var(${token}) calc(0.4 * 100%), transparent)`,
      )
    }
  })

  it('keeps the nested alias structure that existing components rely on', () => {
    for (const group of ['surface', 'text', 'accent', 'obsidian', 'ink']) {
      expect(typeof extend.colors[group], `${group} must stay a nested alias group`).toBe('object')
    }
    for (const shade of ['950', '900', '800', '700', '600']) {
      expect(solid(color(`obsidian.${shade}`)), `obsidian.${shade} must survive`).toMatch(/^var\(--/)
      expect(solid(color(`ink.${shade}`)), `ink.${shade} must survive`).toMatch(/^var\(--/)
    }
    expect(solid(color('accent.strong'))).toBe('var(--accent-strong)')
    expect(solid(color('accent.ink'))).toBe('var(--accent-ink)')
    expect(solid(color('text.muted'))).toBe('var(--text-muted)')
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
    const references = Array.from(configSource.matchAll(/var\((--[\w-]+)\)|'(--[\w-]+)'/g), (match) => match[1] ?? match[2])
    expect(references.length).toBeGreaterThan(0)
    for (const token of references) {
      expect(tokensCss, `${token} must be defined in design-tokens.css`).toContain(`${token}:`)
    }
  })

  it('emits alpha utilities in a built CSS artifact', async () => {
    const probe =
      '<div class="border-accent/40 bg-canvas/85 ring-accent/70 bg-volt/15"></div>'
    // Tailwind's published Config type does not model function-based colour
    // values, although its runtime resolves them (see withAlphaValue).
    const probeConfig = { ...config, content: [{ raw: probe }] } as unknown as Config
    const built = await postcss([
      tailwindcss({ config: probeConfig }),
    ]).process('@tailwind utilities;', { from: undefined })

    expect(built.css, 'a representative /40 utility must be emitted').toContain('.border-accent\\/40')
    expect(built.css, 'the /85 canvas utility must be emitted').toContain('.bg-canvas\\/85')
    expect(built.css, '/40 border must use the token with alpha').toContain(
      'color-mix(in srgb, var(--accent) calc(0.4 * 100%), transparent)',
    )
    expect(built.css, '/85 background must use the token with alpha').toContain(
      'color-mix(in srgb, var(--canvas) calc(0.85 * 100%), transparent)',
    )
  })
})
