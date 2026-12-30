import type { Edge, Node } from '../freeflow/types'

export type PortType =
  'any' | 'text' | 'number' | 'json' | 'table' | 'model' | 'tool' | 'error'

export interface PortTypeMeta {
  label: string
  token: string
}

export const PORT_TYPE_META: Record<PortType, PortTypeMeta> = {
  any: { label: 'Any', token: '--ff-port-any' },
  text: { label: 'Text', token: '--ff-port-text' },
  number: { label: 'Number', token: '--ff-port-number' },
  json: { label: 'JSON', token: '--ff-port-json' },
  table: { label: 'Table', token: '--ff-port-table' },
  model: { label: 'Model', token: '--ff-port-model' },
  tool: { label: 'Tool', token: '--ff-port-tool' },
  error: { label: 'Error', token: '--ff-port-error' },
}

export function isTypedPortCompatible(
  sourceType: PortType,
  targetAccepts: readonly PortType[],
): boolean {
  if (targetAccepts.length === 0) return true
  if (sourceType === 'error') return targetAccepts.includes('error')
  if (sourceType === 'any' || targetAccepts.includes('any')) return true
  return targetAccepts.includes(sourceType)
}

export function hasUncontrolledCycle(
  nodes: readonly Pick<Node, 'id'>[],
  edges: readonly Pick<Edge, 'id' | 'source' | 'target'>[],
  loopEdgeIds: ReadonlySet<string> = new Set(),
): boolean {
  const adjacency = new Map<string, string[]>()
  for (const node of nodes) adjacency.set(node.id, [])
  for (const edge of edges) {
    if (loopEdgeIds.has(edge.id)) continue
    const list = adjacency.get(edge.source)
    if (list) list.push(edge.target)
  }

  const state = new Map<string, 0 | 1 | 2>()
  const visit = (id: string): boolean => {
    state.set(id, 1)
    for (const next of adjacency.get(id) ?? []) {
      const nextState = state.get(next) ?? 0
      if (nextState === 1) return true
      if (nextState === 0 && visit(next)) return true
    }
    state.set(id, 2)
    return false
  }

  for (const node of nodes) {
    if ((state.get(node.id) ?? 0) === 0 && visit(node.id)) return true
  }
  return false
}

export function pruneOrphanedPortEdges<TEdge extends Edge>(
  edges: readonly TEdge[],
  nodeId: string,
  activeSourceHandles: ReadonlySet<string>,
): TEdge[] {
  return edges.filter((edge) => {
    if (edge.source !== nodeId) return true
    if (!edge.sourceHandle) return true
    return activeSourceHandles.has(edge.sourceHandle)
  })
}
