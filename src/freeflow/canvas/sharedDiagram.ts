import { createContext } from 'react'
import type { Viewport } from '../types'

/** Graphs on the demonstration board share the board's screen-space camera. */
export const SharedDiagram = createContext<{
  viewport: () => Viewport
  move: (viewport: Viewport) => void
  active: () => boolean
} | null>(null)

export function diagramScale(element: Element | null) {
  if (!(element instanceof HTMLElement) || !element.offsetWidth) return 1
  const { width } = element.getBoundingClientRect()
  if (!width || Math.abs(width - element.offsetWidth) < 1) return 1
  return width / element.offsetWidth
}
