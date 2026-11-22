import { describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import {
  ArenaLights,
  CrystalLiveCard,
  CrystalScan,
  HoloCard,
  PageTransition,
} from '@/components/motion/Motion'
import { tournaments } from '@/data/fixtures/tournaments'

type ChangeListener = (event: MediaQueryListEvent) => void

/**
 * jsdom has no real media-query engine, so capture the change listeners the
 * hook subscribes to and drive them by hand.
 */
function mockMotionQuery(initial: boolean) {
  let matches = initial
  const listeners = new Set<ChangeListener>()
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: (_type: string, listener: ChangeListener) => {
          listeners.add(listener)
        },
        removeEventListener: (_type: string, listener: ChangeListener) => {
          listeners.delete(listener)
        },
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  )
  return {
    setMatches(next: boolean) {
      matches = next
      listeners.forEach((listener) => listener({ matches: next } as MediaQueryListEvent))
    },
  }
}

describe('restrained motion contract', () => {
  it('renders no decorative arena orbs or scan sweep', () => {
    const orbs = render(<ArenaLights />)
    const scans = render(<CrystalScan />)

    expect(orbs.container.querySelector('[data-crystal-orb]')).toBeNull()
    expect(scans.container.querySelector('[data-crystal-scan]')).toBeNull()
  })

  it('renders HoloCard as a plain surface without pointer-tracking variables', () => {
    const { container } = render(
      <HoloCard className="surface">
        <div>card</div>
      </HoloCard>,
    )
    const root = container.firstElementChild as HTMLElement

    expect(root.tagName).toBe('DIV')
    expect(root.style.getPropertyValue('--mx')).toBe('')
    expect(root.style.getPropertyValue('--my')).toBe('')
    expect(root.getAttribute('data-motion')).toBeNull()
    expect(root).toHaveTextContent('card')
  })

  it('reports motion state on PageTransition and honors reduced motion', async () => {
    const query = mockMotionQuery(false)
    const { container } = render(
      <PageTransition>
        <div>page</div>
      </PageTransition>,
    )

    expect(container.querySelector('[data-motion="on"]')).not.toBeNull()

    query.setMatches(true)

    await waitFor(() => expect(container.querySelector('[data-motion="off"]')).not.toBeNull())
  })

  it('renders the live card progress fill from repository data', async () => {
    mockMotionQuery(false)
    const { container } = render(<CrystalLiveCard tournament={tournaments[0]} />)

    await waitFor(() => expect(container.querySelector('.origin-left')).not.toBeNull())
  })
})
