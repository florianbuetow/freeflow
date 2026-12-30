import { memo, useEffect, useRef, useState } from 'react'
import { FreeflowProvider } from '../freeflow/index'
import { PlaygroundDemo } from './PlaygroundDemo'

export const FeatureCardCanvas = memo(function FeatureCardCanvas({
  featureId,
  name,
  eager = false,
  refitKey = 0,
  navigate,
}: {
  featureId: string
  name: string
  eager?: boolean
  refitKey?: number
  navigate: (path: string) => void
}) {
  const container = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(eager)

  useEffect(() => {
    if (visible || !container.current) return
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' },
    )
    observer.observe(container.current)
    return () => observer.disconnect()
  }, [visible])

  const mounted = visible || eager

  return (
    <section
      ref={container}
      className="land-card-canvas"
      aria-label={`${name} live demo`}
    >
      {mounted ? (
        <FreeflowProvider key={refitKey} initialMinZoom={0.1}>
          <PlaygroundDemo
            selection={{ demo: featureId }}
            navigate={navigate}
            promptForKey={false}
          />
        </FreeflowProvider>
      ) : (
        <div className="land-card-placeholder" aria-hidden="true">
          <span>Scroll to load live demo…</span>
        </div>
      )}
    </section>
  )
})
