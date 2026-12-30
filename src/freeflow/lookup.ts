import type { Node, Edge, Rect, Connection, Point } from './types'
export type InternalNode<N extends Node = Node> = N & {
  measured: { width?: number; height?: number }
  internals: { positionAbsolute: Point; z: number; userNode: N }
}
export type NodeConnection = Connection & { edgeId: string }
export function lookupNodes<N extends Node>(
  nodes: N[],
  nodeOrigin: [number, number] = [0, 0],
  measurements: Record<string, { width: number; height: number }> = {},
) {
  const byId = new Map(nodes.map((n) => [n.id, n])),
    nodeLookup = new Map<string, InternalNode<N>>(),
    parentLookup = new Map<string, Map<string, InternalNode<N>>>()
  function visit(n: N, path: Set<string>): InternalNode<N> {
    const cached = nodeLookup.get(n.id)
    if (cached) return cached
    if (path.has(n.id)) throw new Error('Node parent cycle at ' + n.id)
    path.add(n.id)
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    const p = parent
      ? visit(parent, path).internals.positionAbsolute
      : { x: 0, y: 0 }
    const measured = {
      width:
        measurements[n.id]?.width ??
        n.measured?.width ??
        n.width ??
        n.initialWidth,
      height:
        measurements[n.id]?.height ??
        n.measured?.height ??
        n.height ??
        n.initialHeight,
    }
    const [ox, oy] = n.origin ?? nodeOrigin
    const item = {
      ...n,
      measured,
      internals: {
        positionAbsolute: {
          x: p.x + n.position.x - (measured.width ?? 0) * ox,
          y: p.y + n.position.y - (measured.height ?? 0) * oy,
        },
        z: (n.zIndex ?? 0) + (n.selected ? 1000 : 0),
        userNode: n,
      },
    }
    nodeLookup.set(n.id, item)
    if (parent) {
      const children = parentLookup.get(parent.id) ?? new Map()
      children.set(n.id, item)
      parentLookup.set(parent.id, children)
    }
    return item
  }
  for (const n of nodes) visit(n, new Set())
  return {
    nodes,
    nodeLookup,
    parentLookup,
    nodesInitialized:
      nodes.length > 0 &&
      nodes.every(
        (n) =>
          n.hidden ||
          (nodeLookup.get(n.id)?.measured.width !== undefined &&
            nodeLookup.get(n.id)?.measured.height !== undefined),
      ),
  }
}
export function lookupEdges<E extends Edge>(edges: E[]) {
  const edgeLookup = new Map(edges.map((e) => [e.id, e])),
    connectionLookup = new Map<string, Map<string, NodeConnection>>()
  for (const e of edges) {
    const connection = {
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
      edgeId: e.id,
    }
    for (const [id, type, handle] of [
      [e.source, 'source', e.sourceHandle],
      [e.target, 'target', e.targetHandle],
    ] as const) {
      for (const key of [
        id,
        id + '-' + type,
        ...(handle ? [id + '-' + type + '-' + handle] : []),
      ]) {
        const map = connectionLookup.get(key) ?? new Map()
        map.set(e.id, connection)
        connectionLookup.set(key, map)
      }
    }
  }
  return { edges, edgeLookup, connectionLookup }
}
export function internalRect(n: InternalNode): Rect {
  return {
    ...n.internals.positionAbsolute,
    width: n.measured.width ?? 0,
    height: n.measured.height ?? 0,
  }
}
export function overlaps(rect: Rect, other: Rect, partially: boolean) {
  const width = Math.max(
      0,
      Math.min(rect.x + rect.width, other.x + other.width) -
        Math.max(rect.x, other.x),
    ),
    height = Math.max(
      0,
      Math.min(rect.y + rect.height, other.y + other.height) -
        Math.max(rect.y, other.y),
    )
  const area = width * height
  return (
    area > 0 &&
    (partially ||
      area >= Math.min(rect.width * rect.height, other.width * other.height))
  )
}

export function boundsNode(n: InternalNode): Node {
  return { ...n, origin: [0, 0], position: n.internals.positionAbsolute }
}
