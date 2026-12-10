import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/app/App'
import { AnimatedNumber, Reveal } from '@/components/motion/Motion'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const readSource = (relative: string) => readFileSync(path.join(repoRoot, relative), 'utf8')
const appSource = readSource('src/app/App.tsx')
const motionSource = readSource('src/components/motion/Motion.tsx')

// Mode is mutable per test so the same App can render both branches.
const { mode } = vi.hoisted(() => ({ mode: { configurationError: null as string | null } }))
vi.mock('@/data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/data')>()
  return {
    ...actual,
    get configurationError() {
      return mode.configurationError
    },
  }
})

// The landing page suspends so the app-level RouteFallback is observable.
vi.mock('@/pages/LandingPage', () => ({
  LandingPage: () => {
    throw new Promise<void>(() => {})
  },
}))

function mockReducedMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('prefers-reduced-motion') ? matches : false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  )
}

beforeEach(() => {
  mode.configurationError = null
  window.history.pushState({}, '', '/')
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  mode.configurationError = null
  window.history.pushState({}, '', '/')
})

describe('app-level motion and accessibility audit', () => {
  it('keeps the error boundary, suspense boundary and user motion preference', () => {
    expect(appSource).toContain('<MotionConfig reducedMotion="user">')
    expect(appSource).toContain('<ErrorBoundary>')
    expect(appSource).toContain('<Suspense fallback={<RouteFallback />}>')
  })

  it('renders the configuration error card on token surfaces without glass or blur', () => {
    mode.configurationError = 'Missing Supabase env'
    render(<App />)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Configuration required')
    expect(alert).toHaveTextContent('Missing Supabase env')
    expect(alert).toHaveTextContent('Add the missing values to your environment and reload.')

    const card = alert.querySelector('div') as HTMLElement
    expect(card).toHaveClass('rounded-r5', 'border-line', 'bg-panel', 'ring-offset-canvas')
    expect(card.className).not.toMatch(/glass|blur|bg-gradient|rounded-(?:lg|xl|2xl|3xl)\b/i)
  })

  it('exposes the loading fallback as a status region on a token surface with a reduced-motion spinner', async () => {
    render(<App />)

    const status = await screen.findByRole('status', { name: 'Loading page' })
    const panel = status.querySelector('div') as HTMLElement
    expect(status).toHaveTextContent('Loading')
    expect(panel).toHaveClass('rounded-r5', 'border-line', 'bg-panel', 'ring-offset-canvas')
    expect(panel.className).not.toMatch(/glass|blur|bg-gradient/i)

    const spinner = status.querySelector('.animate-spin') as HTMLElement
    expect(spinner).not.toBeNull()
    expect(spinner).toHaveClass('motion-reduce:animate-none')
  })

  it('renders Reveal and AnimatedNumber at their final frames under reduced motion', () => {
    mockReducedMotion(true)
    const { container } = render(
      <Reveal>
        <AnimatedNumber value={128} />
      </Reveal>,
    )
    const reveal = container.firstElementChild as HTMLElement

    expect(reveal.style.opacity).toBe('1')
    expect(reveal.style.transform).toMatch(/^translateY\(0(?:px)?\)$/)
    expect(reveal.style.transition).toBe('none')
    expect(screen.getByText('128')).toBeInTheDocument()
  })

  it('keeps owned surfaces free of blanket hover fades, ambient loops and legacy glass classes', () => {
    for (const [name, source] of Object.entries({ app: appSource, motion: motionSource })) {
      expect(source, `${name}: blanket hover fade`).not.toMatch(/whileHover|onMouseMove|hover:opacity|transition-all/i)
      expect(source, `${name}: ambient or decorative animation`).not.toMatch(
        /animate-pulse|animate-ping|animate-bounce|parallax|crystal-scan|infinite/i,
      )
      expect(source, `${name}: legacy surface`).not.toMatch(
        /backdrop-blur|blur-|glass|bg-gradient|\bbg-black\b|\btext-white(?:\/\d+)?\b/i,
      )
    }
  })
})
