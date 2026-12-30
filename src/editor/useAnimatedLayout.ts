import { useEffect, useRef, useState } from 'react'
import type { Graph } from '../freeflow/canvas/model'

const durationMs = 340

export function useAnimatedLayout() {
  const [frame, setFrame] = useState<{ target: Graph; graph: Graph } | null>(
    null,
  )
  const id = useRef(0)
  useEffect(() => () => cancelAnimationFrame(id.current), [])
  function animate(from: Graph, to: Graph) {
    cancelAnimationFrame(id.current)
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setFrame(null)
      return
    }
    const starts = new Map(from.nodes.map((n) => [n.id, n]))
    let start: number | null = null
    const interpolate = (blend: number): Graph => ({
      ...to,
      nodes: to.nodes.map((n) => {
        const before = starts.get(n.id)
        return before
          ? {
              ...n,
              x: before.x + (n.x - before.x) * blend,
              y: before.y + (n.y - before.y) * blend,
            }
          : n
      }),
    })
    setFrame({ target: to, graph: interpolate(0) })
    const step = (now: number) => {
      if (start === null) start = now
      const t = Math.min(1, (now - start) / durationMs)
      const blend = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      if (t >= 1) {
        setFrame(null)
        return
      }
      setFrame({ target: to, graph: interpolate(blend) })
      id.current = requestAnimationFrame(step)
    }
    id.current = requestAnimationFrame(step)
  }
  return { frame, animate }
}
