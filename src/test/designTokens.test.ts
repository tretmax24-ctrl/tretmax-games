import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const tokensCss = readFileSync(path.join(repoRoot, 'src/styles/design-tokens.css'), 'utf8')
const indexCss = readFileSync(path.join(repoRoot, 'src/index.css'), 'utf8')
const authPageSource = readFileSync(path.join(repoRoot, 'src/pages/AuthPage.tsx'), 'utf8')

const paletteAndScale: Record<string, string> = {
  canvas: '#0E1014',
  panel: '#171B22',
  surface: '#161A22',
  elevated: '#1E2430',
  line: '#3A424F',
  muted: '#8DA0B8',
  text: '#F2F4F8',
  accent: '#6FE0B0',
  'accent-dim': '#2B7458',
  'accent-strong': '#A6F0D0',
  'accent-ink': '#0E1014',
  'accent-alt': '#FF8A8F',
  success: '#5FD1A1',
  warning: '#E5B567',
  danger: 'var(--accent-alt)',
  info: '#7BAFD4',
  r1: '2px',
  r2: '4px',
  r3: '6px',
  r4: '8px',
  r5: '12px',
  r6: '16px',
  display: "system-ui, -apple-system, 'Segoe UI', Inter, 'Noto Sans', sans-serif",
  'font-ui': "system-ui, -apple-system, 'Segoe UI', Inter, 'Noto Sans', sans-serif",
  'shadow-panel': '0 1px 2px rgba(0,0,0,.28)',
  'shadow-dialog': '0 18px 48px -28px rgba(0,0,0,.8)',
}

// Legacy names must remain available to unmigrated call sites, but as aliases
// onto the canonical tokens rather than as a second, conflicting palette.
const legacyAliases: Record<string, string> = {
  obsidian: '--canvas',
  deep: '--surface',
  glass: '--panel',
  ice: '--info',
  champagne: '--accent',
  platinum: '--text',
  'ink-950': '--canvas',
  'ink-900': '--surface',
  'ink-800': '--elevated',
  'ink-700': '--line',
  'ink-600': '--muted',
  volt: '--accent',
  aqua: '--info',
  ember: '--danger',
  violet: '--muted',
  magenta: '--danger',
  'text-strong': '--text',
  'text-muted': '--muted',
  aurora: '--accent',
  'ember-grad': '--danger',
  'ice-grad': '--info',
  'mint-grad': '--accent',
  'surface-1': '--elevated',
  'surface-2': '--surface',
  'surface-raised': '--elevated',
  raised: '--elevated',
  border: '--line',
  'glass-border': '--line',
  'glass-border-soft': '--line',
  'border-hairline': '--line',
}

function rootBlock(css: string): string {
  return css.match(/:root\s*\{([\s\S]*?)\}/)?.[1] ?? ''
}

function rootDeclarations(css: string): Map<string, string> {
  const declarations = new Map<string, string>()
  for (const match of rootBlock(css).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    declarations.set(match[1], match[2].trim())
  }
  return declarations
}

/** Resolve an alias chain such as `--danger -> --accent-alt` to its literal. */
function tokenColor(name: string, declarations: Map<string, string>, seen = new Set<string>()): string {
  const raw = declarations.get(name)
  expect(raw, `${name} must be declared in the token sheet`).toBeTruthy()
  const alias = raw!.match(/^var\((--[\w-]+)\)$/)
  if (!alias) return raw!
  expect(seen.has(name), `cyclic alias at ${name}`).toBe(false)
  seen.add(name)
  return tokenColor(alias[1], declarations, seen)
}

function relativeLuminance(hex: string): number {
  expect(hex, `${hex} must be a six-digit hex colour`).toMatch(/^#[0-9A-Fa-f]{6}$/)
  const channels = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

/** WCAG 2.x contrast ratio; order of the two colours does not matter. */
function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a)
  const second = relativeLuminance(b)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

// Everything before the first @layer is the global rule region; component and
// utility layers are deliberately excluded from the "global rule" assertion.
function globalRules(css: string): string {
  const layerAt = css.indexOf('@layer')
  return layerAt === -1 ? css : css.slice(0, layerAt)
}

function declarationBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`))?.[1] ?? ''
}

describe('global design tokens', () => {
  it('defines every exact token in the token sheet :root', () => {
    const root = rootBlock(tokensCss)
    expect(root, 'design-tokens.css must define a :root block').not.toBe('')
    for (const [name, value] of Object.entries(paletteAndScale)) {
      expect(root, `expected --${name}: ${value};`).toContain(`--${name}: ${value};`)
    }
  })

  it('maps every legacy alias to a canonical token', () => {
    for (const [alias, target] of Object.entries(legacyAliases)) {
      expect(tokensCss, `expected --${alias}: var(${target});`).toContain(
        `--${alias}: var(${target});`,
      )
    }
  })

  it('imports the token sheet before every @tailwind directive', () => {
    const importStatement = "@import './styles/design-tokens.css';"
    const importAt = indexCss.indexOf(importStatement)
    expect(importAt, `index.css must contain ${importStatement}`).toBeGreaterThanOrEqual(0)
    for (const directive of [
      '@tailwind base;',
      '@tailwind components;',
      '@tailwind utilities;',
    ]) {
      const directiveAt = indexCss.indexOf(directive)
      expect(directiveAt, `index.css must contain ${directive}`).toBeGreaterThanOrEqual(0)
      expect(importAt, `${importStatement} must come before ${directive}`).toBeLessThan(
        directiveAt,
      )
    }
  })

  it('ships the canonical tokens in the Vite-emitted CSS', () => {
    // Run the real Vite build out-of-process: importing Vite inside jsdom breaks
    // esbuild, and `write: false` keeps the build from touching dist/.
    const probe = [
      "import { build } from 'vite'",
      'const result = await build({',
      '  root: process.cwd(),',
      '  configFile: false,',
      "  logLevel: 'silent',",
      '  build: {',
      '    write: false,',
      '    cssCodeSplit: true,',
      '    cssMinify: false,',
      '    lib: { entry: \'src/index.css\', formats: [\'es\'], fileName: \'tokens-probe\' },',
      '  },',
      '})',
      'const outputs = Array.isArray(result) ? result : [result]',
      "const css = outputs.flatMap(o => o.output)",
      "  .filter(c => c.type === 'asset' && c.fileName.endsWith('.css'))",
      "  .map(c => String(c.source)).join('\\n')",
      'process.stdout.write(JSON.stringify({ css }))',
    ].join('\n')
    const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', probe], {
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 12_000,
    })
    const emittedCss = (JSON.parse(stdout) as { css: string }).css

    expect(emittedCss, 'Vite should emit a CSS asset').not.toBe('')
    // Vite drops an @import placed after other statements, so this assertion
    // fails until the token sheet is imported ahead of the @tailwind directives.
    expect(emittedCss).toContain('--canvas: #0E1014')
    expect(emittedCss).toContain('--accent: #6FE0B0')
    expect(emittedCss).toContain('--accent-ink: #0E1014')
    expect(emittedCss).toContain('--text: #F2F4F8')
  })

  it('drives body, selection, focus and scrollbars from the new tokens', () => {
    expect(indexCss).toContain('font-family: var(--font-ui);')

    const body = declarationBlock(indexCss, 'body')
    expect(body).toContain('background: var(--canvas);')
    expect(body).toContain('color: var(--text);')
    expect(body).toContain('font-family: var(--font-ui);')

    expect(indexCss).toMatch(/:where\([^)]*\):focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent\)/)

    const selection = declarationBlock(indexCss, '::selection')
    expect(selection).toContain('color: var(--text);')
    expect(selection).toMatch(/background:\s*var\(--accent(-dim)?\)/)

    const thumb = declarationBlock(indexCss, '::-webkit-scrollbar-thumb')
    expect(thumb).toContain('background: var(--line);')
  })

  it('leaves no old obsidian/cream literal in a global rule', () => {
    const globals = globalRules(indexCss)
    for (const oldLiteral of ['#070a0f', '#0d131c', '#121a25', '216, 195, 160']) {
      expect(globals, `global rules must not contain ${oldLiteral}`).not.toContain(oldLiteral)
    }
  })

  it('keeps the canonical palette free of old conflicting literals', () => {
    const root = rootBlock(tokensCss)
    for (const oldLiteral of ['#070a0f', '#0d131c', '#121a25']) {
      expect(root, `token sheet must not map an alias to ${oldLiteral}`).not.toContain(oldLiteral)
    }
  })

  // The old --text / --accent pair is now --accent-ink on --accent (dark ink on
  // mint). --canvas resolves to the same value, so both are guarded explicitly.
  it('keeps every accent/status text pairing at WCAG AA or better', () => {
    const declarations = rootDeclarations(tokensCss)
    const pairs: Array<[string, string]> = [
      ['--accent-ink', '--accent'],
      ['--canvas', '--accent'],
      ['--accent', '--panel'],
      ['--danger', '--panel'],
      ['--text', '--accent-dim'],
    ]
    for (const [foreground, background] of pairs) {
      const ratio = contrastRatio(
        tokenColor(foreground, declarations),
        tokenColor(background, declarations),
      )
      expect(
        ratio,
        `${foreground} on ${background} must reach 4.5:1 (got ${ratio.toFixed(2)}:1)`,
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('does not paint light --text on a light --accent surface', () => {
    // The Google button keeps its `text-text` class contract, so index.css
    // overrides that exact pairing with the dark --accent-ink token.
    expect(authPageSource).toMatch(/bg-accent text-text/)
    expect(indexCss).toMatch(/\.bg-accent\.text-text\s*\{[^}]*color:\s*var\(--accent-ink\)/)
  })
})
