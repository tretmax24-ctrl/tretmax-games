import { useEffect, useRef } from 'react'
import type { AnimationItem } from 'lottie-web'

/**
 * Renders a locally-vendored Lottie animation from /public/motion.
 *
 * Uses the light SVG-only player (164 kB min vs 299 kB for the full build)
 * and loads it on demand so it never enters the initial bundle.
 */
export function LottieAsset({
  src,
  className,
  loop = true,
  label,
}: {
  src: string
  className?: string
  loop?: boolean
  label?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    let animation: AnimationItem | null = null

    import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (!active || !containerRef.current) return
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
      animation = lottie.loadAnimation({
        container: containerRef.current,
        renderer: 'svg',
        loop,
        autoplay: !reduceMotion,
        path: src,
      })
    })

    return () => {
      active = false
      animation?.destroy()
    }
  }, [src, loop])

  return <div ref={containerRef} className={className} role="img" aria-label={label} />
}
