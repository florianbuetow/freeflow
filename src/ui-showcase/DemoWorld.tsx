import { memo, useEffect, useMemo, useRef, useState } from 'react'
import {
  FreeflowProvider,
  useFreeflow,
  ViewportPortal,
} from '../freeflow/index'
import { SharedDiagram } from '../freeflow/canvas/sharedDiagram'
import { PlaygroundDemo } from './PlaygroundDemo'
import { liveFeatures } from './liveFeatures'
import type { PageSelection } from '../routing/pageSelection'

function exampleBounds(index: number, mobile: boolean) {
  const width = index < 2 ? 760 : 900,
    height = index < 2 ? 720 : 560,
    gap = 80
  if (index < 2)
    return {
      x: mobile ? 0 : index * (width + gap),
      y: mobile
        ? -2 * (height + gap) + index * (height + gap)
        : -(height + gap),
      width,
      height,
    }
  const i = index - 2
  const cols = mobile ? 5 : 9
  return {
    x: (i % cols) * (width + gap),
    y: 720 + Math.floor(i / cols) * (height + gap),
    width,
    height,
  }
}
function boardBounds(mobile: boolean, opening: boolean) {
  const boxes = liveFeatures
    .slice(0, opening ? 2 : undefined)
    .map((_, i) => exampleBounds(i, mobile))
  const y = Math.min(...boxes.map((b) => b.y))
  return {
    x: 0,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)),
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  }
}

const WorldExample = memo(function WorldExample({
  index,
  mobile,
  focused,
  navigate,
}: {
  index: number
  mobile: boolean
  focused: boolean
  navigate: (path: string) => void
}) {
  const outer = useFreeflow()
  const ref = useRef<HTMLElement>(null)
  const [visited, visit] = useState(index < 2 || focused)
  useEffect(() => {
    if (visited || !ref.current || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) visit(true)
      },
      { rootMargin: '160px' },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [visited])
  const scope = useMemo(
    () => ({
      viewport: outer.getViewport,
      move: (viewport: ReturnType<typeof outer.getViewport>) => {
        void outer.setViewport(viewport)
      },
      active: () => ref.current?.getAttribute('data-active') === 'true',
    }),
    [outer],
  )
  const feature = liveFeatures[index],
    box = exampleBounds(index, mobile)
  return (
    <section
      ref={ref}
      data-feature={feature.id}
      className="ff-world-example"
      aria-label={feature.name + ' example'}
      style={{
        position: 'absolute',
        pointerEvents: 'auto',
        left: box.x,
        top: box.y,
        width: box.width,
        height: box.height,
      }}
    >
      <h2>{feature.name}</h2>
      <div className="ff-world-content">
        {(visited || focused) && (
          <SharedDiagram.Provider value={scope}>
            <FreeflowProvider>
              <PlaygroundDemo
                selection={{ demo: feature.id }}
                navigate={navigate}
                shared
              />
            </FreeflowProvider>
          </SharedDiagram.Provider>
        )}
      </div>
    </section>
  )
})
export function DemoWorld({
  mobile,
  selection,
  navigate,
}: {
  mobile: boolean
  selection: PageSelection
  navigate: (path: string) => void
}) {
  const outer = useFreeflow()
  const focus = selection.focus
  useEffect(() => {
    if (selection.demo !== 'custom') return
    if (focus === 'custom') {
      void outer.fitView({ padding: '8%', maxZoom: 1.15 })
      return
    }
    const index = liveFeatures.findIndex((f) => f.id === focus)
    const bounds =
      index >= 0
        ? exampleBounds(index, mobile)
        : boardBounds(mobile, focus !== 'all')
    if (focus === 'all') {
      const nodes = outer.getNodes()
      if (nodes.length) {
        const placed = outer.getNodesBounds(nodes)
        const right = Math.max(bounds.x + bounds.width, placed.x + placed.width)
        const bottom = Math.max(
          bounds.y + bounds.height,
          placed.y + placed.height,
        )
        bounds.x = Math.min(bounds.x, placed.x)
        bounds.y = Math.min(bounds.y, placed.y)
        bounds.width = right - bounds.x
        bounds.height = bottom - bounds.y
      }
    }
    void outer.fitBounds(bounds, { padding: '5%', minZoom: 0.02, maxZoom: 1.4 })
  }, [focus, selection, mobile, outer])
  useEffect(() => {
    let active: HTMLElement | null = null
    function activate(event: Event) {
      const section =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('.ff-world-example')
          : null
      if (active !== section) {
        active?.removeAttribute('data-active')
        active = section
        section?.setAttribute('data-active', 'true')
      }
    }
    document.addEventListener('focusin', activate, true)
    document.addEventListener('pointerdown', activate, true)
    return () => {
      document.removeEventListener('focusin', activate, true)
      document.removeEventListener('pointerdown', activate, true)
      active?.removeAttribute('data-active')
    }
  }, [])
  return (
    <ViewportPortal>
      <div className="ff-world">
        {liveFeatures.map((f, index) => (
          <WorldExample
            key={f.id}
            index={index}
            mobile={mobile}
            focused={focus === f.id}
            navigate={navigate}
          />
        ))}
      </div>
    </ViewportPortal>
  )
}
