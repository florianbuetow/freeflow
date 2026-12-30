import { useLayoutEffect, type RefObject } from 'react'
import type { Node, NodeChange } from './types'
import type { FlowStore } from './store'

function measuredNodeElement(element: HTMLElement): HTMLElement {
  return element.querySelector<HTMLElement>('[data-measure-node]') ?? element
}

export function measuredNodeDimensions(element: HTMLElement): {
  width: number
  height: number
} {
  const measured = measuredNodeElement(element)
  return { width: measured.offsetWidth, height: measured.offsetHeight }
}

export function useMeasurements<N extends Node>(
  root: RefObject<HTMLDivElement | null>,
  store: FlowStore,
  nodes: N[],
  notify: (changes: NodeChange<N>[]) => void,
) {
  useLayoutEffect(() => {
    if (!root.current) return
    const elements = Array.from(
        root.current.querySelectorAll<HTMLElement>(
          ':scope > [data-graph-surface] > :is(.freeflow__viewport, .ff-world-geometry) > [data-canvas-node]',
        ),
      ),
      byId = new Map(nodes.map((n) => [n.id, n]))
    const measure = () => {
      const before = store.getState().measurements ?? {},
        next: Record<string, { width: number; height: number }> = { ...before },
        changes: NodeChange<N>[] = []
      for (const el of elements) {
        const id = el.dataset.canvasNode
        if (!id) continue
        const node = byId.get(id),
          { width, height } = measuredNodeDimensions(el)
        if (
          !node ||
          width <= 0 ||
          height <= 0 ||
          (before[id]?.width === width && before[id]?.height === height)
        )
          continue
        next[id] = { width, height }
        if (node.measured?.width !== width || node.measured.height !== height)
          changes.push({
            type: 'dimensions',
            id,
            dimensions: { width, height },
          })
      }
      for (const id of Object.keys(next)) if (!byId.has(id)) delete next[id]
      if (
        Object.keys(next).length !== Object.keys(before).length ||
        Object.keys(next).some((id) => next[id] !== before[id])
      )
        store.setState({ measurements: next })
      if (changes.length) notify(changes)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    elements.forEach((el) => observer.observe(measuredNodeElement(el)))
    return () => observer.disconnect()
  }, [root, store, nodes, notify])
}
