import type { FlowNode } from '../freeflow/canvas/model.ts'
import type { Position } from '../freeflow/types.ts'
interface HandleAnchor {
  id: string | null
  nodeId: string
  type: 'source' | 'target'
  x: number
  y: number
  position: Position
}
function position(value: unknown, fallback: Position): Position {
  return value === 'top' ||
    value === 'right' ||
    value === 'bottom' ||
    value === 'left'
    ? value
    : fallback
}
export function anchors(n: FlowNode): HandleAnchor[] {
  const raw = n.freeflow
  if (!raw) return []
  if (Array.isArray(raw.handles))
    return raw.handles.flatMap((h) => {
      if (
        !h ||
        typeof h !== 'object' ||
        !['source', 'target'].includes(h.type) ||
        !Number.isFinite(h.x) ||
        !Number.isFinite(h.y)
      )
        return []
      return [
        {
          id: typeof h.id === 'string' ? h.id : null,
          nodeId: n.id,
          type: h.type,
          position: position(
            h.position,
            h.type === 'source' ? 'bottom' : 'top',
          ),
          x: n.x + h.x + (typeof h.width === 'number' ? h.width / 2 : 0),
          y: n.y + h.y + (typeof h.height === 'number' ? h.height / 2 : 0),
        },
      ]
    })
  const types: ('source' | 'target')[] =
    n.kind === 'group'
      ? []
      : n.kind === 'input'
        ? ['source']
        : n.kind === 'output'
          ? ['target']
          : ['source', 'target']
  return types.map((type) => {
    const side = position(
      raw[type + 'Position'],
      type === 'source' ? 'bottom' : 'top',
    )
    return {
      nodeId: n.id,
      id: null,
      type,
      position: side,
      x: n.x + (side === 'left' ? 0 : side === 'right' ? n.width : n.width / 2),
      y:
        n.y +
        (side === 'top' ? 0 : side === 'bottom' ? n.height : n.height / 2),
    }
  })
}
