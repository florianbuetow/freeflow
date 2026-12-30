import type {
  Connection,
  Edge,
  EdgeChange,
  Node,
  NodeChange,
  Rect,
  Viewport,
} from './types'
export function isNode(value: unknown): value is Node {
  return (
    !!value &&
    typeof value === 'object' &&
    'id' in value &&
    'position' in value &&
    !('source' in value)
  )
}
export function isEdge(value: unknown): value is Edge {
  return (
    !!value &&
    typeof value === 'object' &&
    'id' in value &&
    'source' in value &&
    'target' in value
  )
}
function edgeId(c: Connection) {
  const parts = [c.source, c.sourceHandle, c.target, c.targetHandle]
  return (
    'ff-edge:' +
    parts.map((part) => (part ? encodeURIComponent(part) : '')).join(':')
  )
}
interface EdgeOptions {
  getEdgeId?: (connection: Connection) => string
  onError?: (code: string, message: string) => void
}
function validEndpoints(c: Connection, options: EdgeOptions) {
  if (c.source && c.target) return true
  options.onError?.(
    'missing-endpoint',
    'Select both endpoints before connecting nodes.',
  )
  return false
}
export function addEdge<E extends Edge>(
  connection: E | Connection,
  edges: E[],
  options: EdgeOptions = {},
): E[] {
  if (!validEndpoints(connection, options)) return edges
  if (
    edges.some(
      (e) =>
        e.source === connection.source &&
        e.target === connection.target &&
        (e.sourceHandle || null) === (connection.sourceHandle || null) &&
        (e.targetHandle || null) === (connection.targetHandle || null),
    )
  )
    return edges
  const added = {
    ...connection,
    ...(!('id' in connection) && {
      id: (options.getEdgeId ?? edgeId)(connection),
    }),
  } as E
  if (added.sourceHandle === null) delete added.sourceHandle
  if (added.targetHandle === null) delete added.targetHandle
  return [...edges, added]
}
export function reconnectEdge<E extends Edge>(
  old: E,
  next: Connection,
  edges: E[],
  options: EdgeOptions & { shouldReplaceId?: boolean } = {},
): E[] {
  if (!validEndpoints(next, options)) return edges
  if (!edges.some((e) => e.id === old.id)) {
    options.onError?.(
      'unknown-edge',
      `Cannot reconnect ${old.id} because it is absent from the graph.`,
    )
    return edges
  }
  return [
    ...edges.filter((e) => e.id !== old.id),
    {
      ...old,
      ...next,
      id:
        options.shouldReplaceId === false
          ? old.id
          : (options.getEdgeId ?? edgeId)(next),
      sourceHandle: next.sourceHandle,
      targetHandle: next.targetHandle,
    },
  ]
}
export function getConnectedEdges<E extends Edge>(
  nodes: { id: string }[],
  edges: E[],
): E[] {
  const ids = new Set(nodes.map((n) => n.id))
  return edges.filter((e) => ids.has(e.source) || ids.has(e.target))
}
export function getIncomers<N extends Node>(
  node: { id: string },
  nodes: N[],
  edges: Edge[],
): N[] {
  const ids = new Set(
    edges.filter((e) => e.target === node.id).map((e) => e.source),
  )
  return nodes.filter((n) => ids.has(n.id))
}
export function getOutgoers<N extends Node>(
  node: { id: string },
  nodes: N[],
  edges: Edge[],
): N[] {
  const ids = new Set(
    edges.filter((e) => e.source === node.id).map((e) => e.target),
  )
  return nodes.filter((n) => ids.has(n.id))
}
export function getNodesBounds(
  nodes: Node[],
  options: { nodeOrigin?: [number, number] } = {},
): Rect {
  if (!nodes.length) return { x: 0, y: 0, width: 0, height: 0 }
  const bounds = nodes.map((n) => {
    const width = n.measured?.width ?? n.width ?? 0,
      height = n.measured?.height ?? n.height ?? 0
    const [ox, oy] = n.origin ?? options.nodeOrigin ?? [0, 0]
    return {
      x: n.position.x - width * ox,
      y: n.position.y - height * oy,
      width,
      height,
    }
  })
  const x = Math.min(...bounds.map((r) => r.x)),
    y = Math.min(...bounds.map((r) => r.y))
  return {
    x,
    y,
    width: Math.max(...bounds.map((r) => r.x + r.width)) - x,
    height: Math.max(...bounds.map((r) => r.y + r.height)) - y,
  }
}
type Length = number | `${number}px` | `${number}%`
export type Padding =
  | Length
  | Partial<Record<'x' | 'y' | 'left' | 'right' | 'top' | 'bottom', Length>>
function pixels(size: Length, axis: number) {
  return typeof size === 'number'
    ? size
    : size.endsWith('%')
      ? (parseFloat(size) * axis) / 100
      : parseFloat(size)
}
export function getViewportForBounds(
  bounds: Rect,
  width: number,
  height: number,
  minZoom: number,
  maxZoom: number,
  padding: Padding,
): Viewport {
  const pad = typeof padding === 'object' ? padding : { x: padding, y: padding }
  const left = pixels(pad.left ?? pad.x ?? 0, width),
    right = pixels(pad.right ?? pad.x ?? 0, width),
    top = pixels(pad.top ?? pad.y ?? 0, height),
    bottom = pixels(pad.bottom ?? pad.y ?? 0, height)
  const availableW = width - left - right,
    availableH = height - top - bottom
  const zoom = Math.max(
    minZoom,
    Math.min(
      maxZoom,
      availableW / Math.max(1, bounds.width),
      availableH / Math.max(1, bounds.height),
    ),
  )
  return {
    zoom,
    x: left + availableW / 2 - (bounds.x + bounds.width / 2) * zoom,
    y: top + availableH / 2 - (bounds.y + bounds.height / 2) * zoom,
  }
}
export function applyNodeChanges<N extends Node>(
  changes: Iterable<NodeChange<N>>,
  nodes: N[],
): N[] {
  let result = [...nodes]
  for (const change of changes) {
    if (change.type === 'add') {
      result.splice(change.index ?? result.length, 0, change.item)
      continue
    }
    if (change.type === 'remove') {
      result = result.filter((n) => n.id !== change.id)
      continue
    }
    const index = result.findIndex((n) => n.id === change.id)
    if (index < 0) continue
    const n = result[index]
    switch (change.type) {
      case 'data':
        result[index] = { ...n, data: change.data }
        break
      case 'replace':
        result[index] = change.item
        break
      case 'select':
        result[index] = { ...n, selected: change.selected }
        break
      case 'position':
        result[index] = {
          ...n,
          ...(change.position && { position: change.position }),
          ...(change.dragging !== undefined && { dragging: change.dragging }),
        }
        break
      case 'dimensions': {
        const dim = change.dimensions,
          attr = change.setAttributes
        result[index] = {
          ...n,
          ...(dim && { measured: dim }),
          ...(dim &&
            (attr === true || attr === 'width') && { width: dim.width }),
          ...(dim &&
            (attr === true || attr === 'height') && { height: dim.height }),
          ...(change.resizing !== undefined && { resizing: change.resizing }),
        }
        break
      }
    }
  }
  return result
}
export function applyEdgeChanges<E extends Edge>(
  changes: Iterable<EdgeChange<E>>,
  edges: E[],
): E[] {
  let result = [...edges]
  for (const change of changes) {
    if (change.type === 'add') {
      result.splice(change.index ?? result.length, 0, change.item)
      continue
    }
    if (change.type === 'remove') {
      result = result.filter((e) => e.id !== change.id)
      continue
    }
    result = result.map((e) => {
      if (e.id !== change.id) return e
      if (change.type === 'replace') return change.item
      if (change.type === 'select') return { ...e, selected: change.selected }
      if (change.type === 'data') return { ...e, data: change.data }
      return e
    })
  }
  return result
}
