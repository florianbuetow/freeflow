import {
  importGraph,
  type FlowNode,
  type FlowEdge,
  type Graph,
} from '../freeflow/canvas/model.ts'
import type { Viewport } from '../freeflow/types.ts'
type ObjectValue = Record<string, unknown>
function record(value: unknown): value is ObjectValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function object(value: unknown): ObjectValue {
  return record(value) ? value : {}
}
function label(value: unknown, fallback: string) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : fallback
}
function dimension(raw: ObjectValue, key: 'width' | 'height') {
  const style = object(raw.style)[key]
  const measured = object(raw.measured)[key]
  const value =
    raw[key] ??
    measured ??
    raw[key === 'width' ? 'initialWidth' : 'initialHeight'] ??
    style
  if (typeof value === 'number') return value
  if (typeof value === 'string' && /^\d+(\.\d+)?px$/.test(value))
    return parseFloat(value)
  return key === 'width' ? 150 : 48
}
function origin(raw: ObjectValue): [number, number] {
  if (raw.origin === undefined) return [0, 0]
  if (
    !Array.isArray(raw.origin) ||
    raw.origin.length !== 2 ||
    !raw.origin.every((n) => typeof n === 'number' && Number.isFinite(n))
  )
    throw new Error('Node origin requires two finite numbers')
  return [raw.origin[0], raw.origin[1]]
}
function color(raw: ObjectValue) {
  return typeof object(raw.data).color === 'string'
    ? String(object(raw.data).color)
    : '#b4c7dc'
}
function edgeType(type: unknown): FlowEdge['type'] {
  return type === 'straight'
    ? 'straight'
    : type === 'smoothstep' || type === 'step'
      ? 'step'
      : 'bezier'
}
export function readViewport(value: unknown): Viewport {
  if (
    !record(value) ||
    typeof value.x !== 'number' ||
    typeof value.y !== 'number' ||
    typeof value.zoom !== 'number' ||
    !Number.isFinite(value.x) ||
    !Number.isFinite(value.y) ||
    !Number.isFinite(value.zoom) ||
    value.zoom <= 0
  )
    throw new Error('Viewport requires finite x, y and a positive zoom')
  return { x: value.x, y: value.y, zoom: value.zoom }
}
export function readDocument(text: string): {
  graph: Graph
  viewport?: Viewport
} {
  return readGraphValue(JSON.parse(text))
}
export function readGraphValue(value: unknown): {
  graph: Graph
  viewport?: Viewport
} {
  if (
    !record(value) ||
    !Array.isArray(value.nodes) ||
    !Array.isArray(value.edges)
  )
    throw new Error('Expected nodes and edges arrays in the graph document')
  const viewport =
    value.viewport === undefined ? undefined : readViewport(value.viewport)
  if (!value.nodes.some((n) => record(n) && 'position' in n))
    return { graph: importGraph(value), viewport }
  const nodes = value.nodes.map((n: unknown) => {
    if (
      !record(n) ||
      typeof n.id !== 'string' ||
      !record(n.position) ||
      !record(n.data)
    )
      throw new Error('Expected a node with id, position and data')
    const [ox, oy] = origin(n),
      width = dimension(n, 'width'),
      height = dimension(n, 'height')
    if (typeof n.position.x !== 'number' || typeof n.position.y !== 'number')
      throw new Error('Node position requires numeric coordinates')
    return {
      id: n.id,
      label: label(n.data.label, n.id),
      kind: n.type ?? 'default',
      color: color(n),
      width,
      height,
      x: n.position.x - width * ox,
      y: n.position.y - height * oy,
      parentId: n.parentId,
      ...(n.type === 'drawing' && Array.isArray(n.data.stroke)
        ? { stroke: n.data.stroke }
        : {}),
      freeflow: n,
    }
  })
  const nodeIds = new Set(nodes.map((n) => n.id)),
    occupied = new Set([...nodeIds, ...value.edges.map((e) => object(e).id)]),
    originalIds = new Set<string>()
  const edges = value.edges.map((e: unknown) => {
    if (!record(e) || typeof e.id !== 'string')
      throw new Error('Expected an edge with an id')
    if (originalIds.has(e.id)) throw new Error('Duplicate edge id: ' + e.id)
    originalIds.add(e.id)
    let id = e.id
    if (nodeIds.has(id)) {
      do {
        id = 'edge:' + id
      } while (occupied.has(id))
      occupied.add(id)
    }
    return {
      id,
      ...(id !== e.id && { documentId: e.id }),
      source: e.source,
      target: e.target,
      label: label(e.label, ''),
      type: edgeType(e.type),
      ...(Array.isArray(e.points) ? { points: e.points } : {}),
      freeflow: e,
    }
  })
  const graph = importGraph({ nodes, edges }),
    byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const absolute = new Map<string, { x: number; y: number }>()
  function position(n: FlowNode): { x: number; y: number } {
    const cached = absolute.get(n.id)
    if (cached) return cached
    const p = n.parentId ? position(byId.get(n.parentId)!) : { x: 0, y: 0 }
    const value = { x: p.x + n.x, y: p.y + n.y }
    absolute.set(n.id, value)
    return value
  }
  return {
    viewport,
    graph: {
      ...graph,
      nodes: graph.nodes.map((n) => ({ ...n, ...position(n) })),
    },
  }
}
function exportNode(n: FlowNode, parent: FlowNode | undefined): ObjectValue {
  const raw = n.freeflow ?? {},
    data = { ...object(raw.data) },
    [ox, oy] = origin(raw)
  const next: ObjectValue = {
    ...raw,
    id: n.id,
    data,
    position: {
      ...object(raw.position),
      x: n.x - (parent?.x ?? 0) + ox * n.width,
      y: n.y - (parent?.y ?? 0) + oy * n.height,
    },
  }
  if (!n.freeflow || n.kind !== (raw.type ?? 'default')) next.type = n.kind
  if (!n.freeflow || n.label !== label(data.label, String(raw.id)))
    data.label = n.label
  if (!n.freeflow || n.color !== color(raw)) data.color = n.color
  if (n.stroke) data.stroke = structuredClone(n.stroke)
  for (const key of ['width', 'height'] as const)
    if (!n.freeflow || dimension(raw, key) !== n[key]) {
      next[key] = n[key]
      if (record(raw.measured))
        next.measured = { ...object(next.measured), [key]: n[key] }
    }
  if (n.parentId) next.parentId = n.parentId
  else delete next.parentId
  return next
}
function exportEdge(e: FlowEdge): ObjectValue {
  const raw = e.freeflow ?? {},
    next: ObjectValue = {
      ...raw,
      id: e.documentId ?? e.id,
      source: e.source,
      target: e.target,
    }
  if (!e.freeflow || edgeType(raw.type) !== e.type)
    next.type = e.type === 'bezier' ? 'default' : e.type
  if (!e.freeflow || label(raw.label, '') !== e.label) next.label = e.label
  if (e.points) next.points = structuredClone(e.points)
  return next
}
export function freeflowDocument(
  graph: Graph,
  viewport: Viewport,
  selection?: ReadonlySet<string>,
) {
  const lookup = new Map(graph.nodes.map((n) => [n.id, n]))
  function selected(value: ObjectValue, key: string) {
    if (!selection) return value
    const active = selection.has(key)
    if (active || value.selected !== undefined) value.selected = active
    return value
  }
  return {
    viewport,
    nodes: graph.nodes.map((n) =>
      selected(
        exportNode(n, n.parentId ? lookup.get(n.parentId) : undefined),
        n.id,
      ),
    ),
    edges: graph.edges.map((e) => selected(exportEdge(e), e.id)),
  }
}
