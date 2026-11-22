import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimatedNumber, PageTransition, ProgressTrack } from '@/components/motion/Motion'
import { MotionControls } from '@/components/motion/MotionControls'
import { SuccessSignal } from '@/components/motion/SuccessSignal'

type ChangeListener = (event: MediaQueryListEvent) => void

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

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('purposeful motion system', () => {
  it('runs a short entrance transition when motion is allowed', () => {
    mockMotionQuery(false)
    const { container } = render(
      <PageTransition>
        <div>page</div>
      </PageTransition>,
    )
    const root = container.firstElementChild as HTMLElement

    expect(root.getAttribute('data-motion')).toBe('on')
    expect(root.style.transition).toContain('160ms')
  })

  it('renders the final frame with no transition under reduced motion', () => {
    mockMotionQuery(true)
    const { container } = render(
      <PageTransition>
        <div>page</div>
      </PageTransition>,
    )
    const root = container.firstElementChild as HTMLElement

    expect(root.getAttribute('data-motion')).toBe('off')
    expect(root.style.transition).toBe('none')
    expect(root.style.opacity).toBe('1')
    expect(root.style.transform).toMatch(/^translateY\(0(?:px)?\)$/)
  })

  it('shows animated numbers immediately under reduced motion', () => {
    mockMotionQuery(true)
    render(<AnimatedNumber value={128} />)

    expect(screen.getByText('128')).toBeInTheDocument()
  })

  it('renders a static success drawing under reduced motion', () => {
    mockMotionQuery(true)
    const { container } = render(<SuccessSignal label="Registration confirmed" />)
    const path = container.querySelector('svg path') as SVGPathElement

    expect(container.querySelector('svg')).not.toBeNull()
    expect(screen.getByRole('img', { name: 'Registration confirmed' })).toBeInTheDocument()
    expect(path.style.animation).toBe('')
    expect(['', 'none']).toContain(window.getComputedStyle(path).animationName)
  })

  it('gives progress a labelled numeric track', () => {
    mockMotionQuery(true)
    const { container } = render(<ProgressTrack value={3} max={4} label="Slots filled" />)

    expect(screen.getByRole('progressbar', { name: 'Slots filled' })).toHaveAttribute('aria-valuenow', '3')
    expect(container.querySelector('.progress-track > span')).toHaveStyle({ width: '75%' })
  })

  it('persists the global motion pause control', () => {
    mockMotionQuery(false)
    render(<MotionControls />)

    fireEvent.click(screen.getByRole('button', { name: 'Pause motion' }))

    expect(localStorage.getItem('tretmax:motion')).toBe('paused')
    expect(screen.getByRole('button', { name: 'Resume motion' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Resume motion' }))
    expect(localStorage.getItem('tretmax:motion')).toBe('on')
  })
})
