import type { HTMLAttributes, MouseEvent, Ref, SVGAttributes } from 'react'
import type { Node, Edge, Rect, Viewport } from './types'
import type { FitViewOptions } from './instance'
import type { PanelPosition } from './components'
import type { AriaLabelConfig } from './types'
export type AttributionOptions = { hideAttribution?: boolean }
export interface Presentation<N extends Node, E extends Edge> extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'onError' | 'onMove'
> {
  ref?: Ref<HTMLDivElement>
  width?: number
  height?: number
  fitViewOptions?: FitViewOptions
  onlyRenderVisibleElements?: boolean
  nodesFocusable?: boolean
  edgesFocusable?: boolean
  disableKeyboardA11y?: boolean
  ariaLabelConfig?: Partial<AriaLabelConfig>
  autoPanOnNodeFocus?: boolean
  zIndexMode?: 'auto' | 'basic' | 'manual'
  elevateEdgesOnSelect?: boolean
  elevateNodesOnSelect?: boolean
  attributionOptions?: AttributionOptions
  attributionPosition?: PanelPosition
  onNodeMouseEnter?: (e: MouseEvent, n: N) => void
  onNodeMouseMove?: (e: MouseEvent, n: N) => void
  onNodeMouseLeave?: (e: MouseEvent, n: N) => void
  onEdgeMouseEnter?: (e: MouseEvent, edge: E) => void
  onEdgeMouseMove?: (e: MouseEvent, edge: E) => void
  onEdgeMouseLeave?: (e: MouseEvent, edge: E) => void
  onError?: (id: string, message: string) => void
  debug?: boolean
  onMove?: (
    event: globalThis.MouseEvent | globalThis.TouchEvent | null,
    viewport: Viewport,
  ) => void
}
export function htmlProps(props: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(props).filter(
      ([key]) =>
        key.startsWith('aria-') ||
        key.startsWith('data-') ||
        [
          'id',
          'title',
          'role',
          'dir',
          'tabIndex',
          'lang',
          'onClick',
          'onDoubleClick',
          'onContextMenu',
          'onFocus',
          'onBlur',
          'onKeyDown',
          'onKeyUp',
          'onPointerDown',
          'onPointerUp',
          'onPointerMove',
          'onDragOver',
          'onDrop',
        ].includes(key),
    ),
  )
}
export interface CanvasPresentation {
  nodeAttrs: (id: string) => HTMLAttributes<HTMLFieldSetElement>
  edgeAttrs: (id: string) => SVGAttributes<SVGGElement>
  showNode: (id: string) => boolean
  showEdge: (id: string) => boolean
  edgeGeometry: (
    id: string,
    coordinates: import('./paths').PathParams,
  ) => [string, number, number, number, number]
  edgeReconnectable: (id: string, end: 'source' | 'target') => boolean
  edgeInteractionWidth: (id: string) => number
  keyboardEnabled: boolean
}
export function intersectsViewport(
  rect: Rect,
  vp: Viewport,
  width: number,
  height: number,
) {
  if (width <= 0 || height <= 0) return true
  return (
    (rect.x + rect.width) * vp.zoom + vp.x >= 0 &&
    (rect.y + rect.height) * vp.zoom + vp.y >= 0 &&
    rect.x * vp.zoom + vp.x <= width &&
    rect.y * vp.zoom + vp.y <= height
  )
}
