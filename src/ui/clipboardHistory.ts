import type { Edge, Node } from '../freeflow/types'

export interface GraphClipboard {
  nodes: Node[]
  edges: Edge[]
}

export function copyGraphSelection(
  nodes: readonly Node[],
  edges: readonly Edge[],
  selectedIds: ReadonlySet<string>,
): GraphClipboard {
  const copiedNodes = nodes
    .filter((node) => selectedIds.has(node.id))
    .map((node) => structuredClone(node))
  const copiedEdges = edges
    .filter(
      (edge) => selectedIds.has(edge.source) && selectedIds.has(edge.target),
    )
    .map((edge) => structuredClone(edge))
  return { nodes: copiedNodes, edges: copiedEdges }
}

export function pasteGraphSelection(
  clipboard: GraphClipboard,
  offset: { x: number; y: number },
  makeId: (prefix: string) => string,
): { nodes: Node[]; edges: Edge[] } {
  const idMap = new Map<string, string>()
  const nodes = clipboard.nodes.map((node) => {
    const nextId = makeId('node')
    idMap.set(node.id, nextId)
    return {
      ...structuredClone(node),
      id: nextId,
      selected: true,
      position: {
        x: node.position.x + offset.x,
        y: node.position.y + offset.y,
      },
    }
  })

  const edges = clipboard.edges.map((edge) => ({
    ...structuredClone(edge),
    id: makeId('edge'),
    source: idMap.get(edge.source) ?? edge.source,
    target: idMap.get(edge.target) ?? edge.target,
    selected: false,
  }))

  return { nodes, edges }
}

export interface GraphHistory<T> {
  push(snapshot: T): void
  beginBatch(snapshot: T): void
  commitBatch(): void
  undo(current: T): T | null
  redo(current: T): T | null
  canUndo(): boolean
  canRedo(): boolean
  clear(): void
}

export function createGraphHistory<T>(maxEntries = 100): GraphHistory<T> {
  if (maxEntries < 1) {
    throw new Error('History maxEntries must be at least 1')
  }
  const past: T[] = []
  const future: T[] = []
  let batchPending: T | null = null

  const pushUnique = (snapshot: T) => {
    const cloned = structuredClone(snapshot)
    const last = past[past.length - 1]
    if (last !== undefined && JSON.stringify(last) === JSON.stringify(cloned)) {
      return
    }
    past.push(cloned)
    if (past.length > maxEntries) past.shift()
    future.length = 0
  }

  return {
    push(snapshot) {
      batchPending = null
      pushUnique(snapshot)
    },
    beginBatch(snapshot) {
      if (batchPending === null) {
        batchPending = structuredClone(snapshot)
      }
    },
    commitBatch() {
      if (batchPending !== null) {
        pushUnique(batchPending)
        batchPending = null
      }
    },
    undo(current) {
      batchPending = null
      const previous = past.pop()
      if (previous === undefined) return null
      future.push(structuredClone(current))
      return structuredClone(previous)
    },
    redo(current) {
      batchPending = null
      const next = future.pop()
      if (next === undefined) return null
      past.push(structuredClone(current))
      return structuredClone(next)
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    clear() {
      past.length = 0
      future.length = 0
      batchPending = null
    },
  }
}
