import { useContext, type HTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { NodeRuntimeContext, EdgeRuntimeContext } from './nodeContext'
import { useNodes, useEdge, useStore, useViewport } from './store'
import { useFreeflow } from './instance'
import type { Position } from './types'
type Alignment = 'start' | 'center' | 'end'
function fraction(value: Alignment) {
  return value === 'start' ? 0 : value === 'end' ? 1 : 0.5
}
function usePortalRoot() {
  return useStore((state) => state.domNode)
}
export function NodeToolbar({
  children,
  nodeId,
  isVisible,
  position = 'top',
  offset = 10,
  align = 'center',
  style,
  className,
  ...attrs
}: HTMLAttributes<HTMLDivElement> & {
  nodeId?: string | string[]
  isVisible?: boolean
  position?: Position
  offset?: number
  align?: Alignment
}) {
  const runtime = useContext(NodeRuntimeContext),
    root = usePortalRoot(),
    nodes = useNodes(),
    api = useFreeflow(),
    vp = useViewport()
  const ids = Array.isArray(nodeId) ? nodeId : [nodeId ?? runtime?.nodeId],
    targets = nodes.filter((n) => ids.includes(n.id))
  if (
    !root ||
    !targets.length ||
    !(
      isVisible ??
      (targets.length === 1 &&
        targets[0].selected &&
        nodes.filter((n) => n.selected).length === 1)
    )
  )
    return null
  const bounds = api.getNodesBounds(targets),
    a = fraction(align),
    horizontal = position === 'top' || position === 'bottom'
  const fx = horizontal ? a : position === 'left' ? 0 : 1,
    fy = horizontal ? (position === 'top' ? 0 : 1) : a
  const x =
    vp.x +
    (bounds.x + bounds.width * fx) * vp.zoom +
    (horizontal ? 0 : position === 'left' ? -offset : offset)
  const y =
    vp.y +
    (bounds.y + bounds.height * fy) * vp.zoom +
    (horizontal ? (position === 'top' ? -offset : offset) : 0)
  return createPortal(
    <div
      {...attrs}
      className={'freeflow__node-toolbar ' + (className ?? '')}
      style={{
        position: 'absolute',
        zIndex: 25,
        left: x,
        top: y,
        display: 'flex',
        transform: `translate(${-100 * (horizontal ? a : 1 - fx)}%,${-100 * (horizontal ? 1 - fy : a)}%)`,
        ...style,
      }}
    >
      {children}
    </div>,
    root,
  )
}
export function EdgeToolbar({
  children,
  edgeId,
  x,
  y,
  isVisible,
  alignX = 'center',
  alignY = 'center',
  className,
  style,
  ...attrs
}: HTMLAttributes<HTMLDivElement> & {
  edgeId?: string
  x?: number
  y?: number
  isVisible?: boolean
  alignX?: 'left' | 'center' | 'right'
  alignY?: 'top' | 'center' | 'bottom'
}) {
  const runtime = useContext(EdgeRuntimeContext),
    edge = useEdge(edgeId ?? runtime?.edgeId ?? ''),
    vp = useViewport(),
    root = usePortalRoot()
  if (!root || !(isVisible ?? edge?.selected)) return null
  const px = x ?? runtime?.x,
    py = y ?? runtime?.y
  if (px === undefined || py === undefined)
    throw new Error(
      'Provide edge toolbar coordinates when rendering outside an edge',
    )
  return createPortal(
    <div
      {...attrs}
      className={'freeflow__edge-toolbar ' + (className ?? '')}
      style={{
        position: 'absolute',
        zIndex: 25,
        left: vp.x + px * vp.zoom,
        top: vp.y + py * vp.zoom,
        transform: `translate(${alignX === 'left' ? 0 : alignX === 'right' ? -100 : -50}%,${alignY === 'top' ? 0 : alignY === 'bottom' ? -100 : -50}%)`,
        ...style,
      }}
    >
      {children}
    </div>,
    root,
  )
}
