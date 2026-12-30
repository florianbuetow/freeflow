export interface Point {
  x: number
  y: number
}

export interface StrokePoint extends Point {
  pressure?: number
}

interface FlowNodeFreeflowMeta {
  selectable?: boolean
  deletable?: boolean
  draggable?: boolean
  connectable?: boolean
  focusable?: boolean
  hidden?: boolean
  zIndex?: number
  className?: string
  ariaLabel?: string
  style?: Record<string, unknown>
  extent?: unknown
  origin?: [number, number]
  [key: string]: unknown
}

interface FlowEdgeFreeflowMeta {
  selectable?: boolean
  deletable?: boolean
  focusable?: boolean
  hidden?: boolean
  animated?: boolean
  sourceHandle?: string | null
  targetHandle?: string | null
  zIndex?: number
  className?: string
  ariaLabel?: string
  style?: Record<string, unknown>
  markerStart?: unknown
  markerEnd?: unknown
  [key: string]: unknown
}

export interface FlowNode extends Point {
  freeflow?: FlowNodeFreeflowMeta
  id: string
  label: string
  kind: string
  width: number
  height: number
  color: string
  parentId?: string
  stroke?: StrokePoint[]
}

export interface FlowEdge {
  documentId?: string
  freeflow?: FlowEdgeFreeflowMeta
  id: string
  source: string
  target: string
  label: string
  type: 'bezier' | 'straight' | 'step'
  points?: Point[]
}

export interface Graph {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

type LayoutMode = 'ranked' | 'grid' | 'radial' | 'force'
type LayoutDirection = 'left-to-right' | 'top-to-bottom'

export interface LayoutOptions {
  mode: LayoutMode
  direction: LayoutDirection
  origin: Point
  nodeGap: number
  rankGap: number
}

const EDGE_TYPES = new Set<FlowEdge['type']>(['bezier', 'straight', 'step'])

function uniqueId(prefix: string, ids: ReadonlySet<string>): string {
  let suffix = 1
  while (ids.has(`${prefix}-${suffix}`)) suffix += 1
  return `${prefix}-${suffix}`
}

function cloneGraph(graph: Graph): Graph {
  return structuredClone(graph)
}

export function createNode(
  graph: Graph,
  input: Omit<FlowNode, 'id'> & { id?: string },
): { graph: Graph; node: FlowNode } {
  const ids = new Set([...graph.nodes, ...graph.edges].map((item) => item.id))
  const id = input.id ?? uniqueId('node', ids)
  if (ids.has(id)) throw new Error(`Node id already exists: ${id}`)
  const node: FlowNode = { ...input, id }
  assertNode(node, 'node')
  return {
    graph: { nodes: [...graph.nodes, node], edges: [...graph.edges] },
    node,
  }
}

export function createEdge(
  graph: Graph,
  input: Omit<FlowEdge, 'id'> & { id?: string },
): { graph: Graph; edge: FlowEdge } {
  const nodeIds = new Set(graph.nodes.map((node) => node.id))
  if (!nodeIds.has(input.source))
    throw new Error(`Unknown source node: ${input.source}`)
  if (!nodeIds.has(input.target))
    throw new Error(`Unknown target node: ${input.target}`)
  const ids = new Set([...nodeIds, ...graph.edges.map((e) => e.id)])
  const id = input.id ?? uniqueId('edge', ids)
  if (ids.has(id)) throw new Error(`Edge id already exists: ${id}`)
  const edge: FlowEdge = { ...input, id }
  assertEdge(edge, 'edge')
  return {
    graph: { nodes: [...graph.nodes], edges: [...graph.edges, edge] },
    edge,
  }
}

export function importGraph(value: unknown): Graph {
  if (
    !isRecord(value) ||
    !Array.isArray(value.nodes) ||
    !Array.isArray(value.edges)
  ) {
    throw new Error('Graph must contain node and edge arrays')
  }
  value.nodes.forEach((node, index) => assertNode(node, `nodes[${index}]`))
  value.edges.forEach((edge, index) => assertEdge(edge, `edges[${index}]`))
  const graph = cloneGraph({ nodes: value.nodes, edges: value.edges })
  validateGraphReferences(graph)
  return graph
}

export function collectDeletions(
  graph: Graph,
  nodeIds: Iterable<string>,
  edgeIds: Iterable<string>,
  options?: {
    isNodeDeletable?: (id: string) => boolean
    isEdgeDeletable?: (id: string) => boolean
    includeConnectedEdges?: boolean
  },
): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const canDeleteNode = (node: FlowNode) =>
    node.freeflow?.deletable !== false &&
    options?.isNodeDeletable?.(node.id) !== false
  const canDeleteEdge = (edge: FlowEdge) =>
    edge.freeflow?.deletable !== false &&
    options?.isEdgeDeletable?.(edge.id) !== false
  const includeConnectedEdges = options?.includeConnectedEdges ?? true
  const requestedNodes = new Set(nodeIds)
  const requestedEdges = new Set(edgeIds)
  const removedNodeIds = new Set(
    graph.nodes
      .filter((n) => requestedNodes.has(n.id) && canDeleteNode(n))
      .map((n) => n.id),
  )
  let changed = true
  while (changed) {
    changed = false
    for (const node of graph.nodes) {
      if (
        node.parentId &&
        removedNodeIds.has(node.parentId) &&
        canDeleteNode(node) &&
        !removedNodeIds.has(node.id)
      ) {
        removedNodeIds.add(node.id)
        changed = true
      }
    }
  }
  const nodes = graph.nodes.filter((node) => removedNodeIds.has(node.id))
  const edges = graph.edges.filter(
    (edge) =>
      (includeConnectedEdges &&
        (removedNodeIds.has(edge.source) || removedNodeIds.has(edge.target))) ||
      (requestedEdges.has(edge.id) && canDeleteEdge(edge)),
  )
  return { nodes, edges }
}

export function deleteElements(graph: Graph, ids: readonly string[]): Graph {
  const { nodes: deletedNodes, edges: deletedEdges } = collectDeletions(
    graph,
    ids,
    ids,
  )
  const removedNodes = new Set(deletedNodes.map((n) => n.id))
  const removedEdges = new Set(deletedEdges.map((e) => e.id))
  return {
    nodes: graph.nodes
      .filter((node) => !removedNodes.has(node.id))
      .map((n) =>
        n.parentId && removedNodes.has(n.parentId) ? withoutParent(n) : n,
      ),
    edges: graph.edges.filter((edge) => !removedEdges.has(edge.id)),
  }
}

export function copySubgraph(
  graph: Graph,
  selectedNodeIds: readonly string[],
  selectedEdgeIds: readonly string[] = [],
): Graph {
  const selected = new Set(selectedNodeIds)
  let changed = true
  while (changed) {
    changed = false
    for (const node of graph.nodes) {
      if (
        node.parentId &&
        selected.has(node.parentId) &&
        !selected.has(node.id)
      ) {
        selected.add(node.id)
        changed = true
      }
    }
  }
  const selectedEdges = new Set(selectedEdgeIds)
  return {
    nodes: graph.nodes
      .filter((node) => selected.has(node.id))
      .map((node) => ({
        ...(node.parentId && !selected.has(node.parentId)
          ? withoutParent(node)
          : node),
        stroke: node.stroke?.map((p) => ({ ...p })),
      })),
    edges: graph.edges
      .filter(
        (edge) =>
          selectedEdges.has(edge.id) ||
          (selected.has(edge.source) && selected.has(edge.target)),
      )
      .map((edge) => ({
        ...edge,
        points: edge.points?.map((point) => ({ ...point })),
      })),
  }
}

export function pasteSubgraph(
  graph: Graph,
  clipboard: Graph,
  offset: Point,
): { graph: Graph; nodeIds: string[]; edgeIds: string[] } {
  const usedIds = new Set(
    [...graph.nodes, ...graph.edges].map((item) => item.id),
  )
  const remap = new Map<string, string>()
  for (const node of clipboard.nodes) {
    const id = uniqueId(node.id, usedIds)
    usedIds.add(id)
    remap.set(node.id, id)
  }
  const nodes = clipboard.nodes.map((node) => ({
    ...node,
    id: requiredMap(remap, node.id),
    x: node.x + offset.x,
    y: node.y + offset.y,
    parentId: node.parentId ? requiredMap(remap, node.parentId) : undefined,
  }))
  const edges = clipboard.edges.flatMap((edge) => {
    const source = remap.get(edge.source)
    const target = remap.get(edge.target)
    if (!source || !target) return []
    const id = uniqueId(edge.id, usedIds)
    usedIds.add(id)
    return [
      {
        ...edge,
        id,
        documentId: undefined,
        source,
        target,
        points: edge.points?.map((point) => ({
          x: point.x + offset.x,
          y: point.y + offset.y,
        })),
      },
    ]
  })
  return {
    graph: {
      nodes: [...graph.nodes, ...nodes],
      edges: [...graph.edges, ...edges],
    },
    nodeIds: nodes.map((node) => node.id),
    edgeIds: edges.map((edge) => edge.id),
  }
}

export function groupNodes(
  graph: Graph,
  nodeIds: readonly string[],
  label: string,
  color: string,
): { graph: Graph; groupId: string } {
  const selected = new Set(nodeIds)
  const nodes = graph.nodes.filter((node) => selected.has(node.id))
  if (nodes.length < 2) throw new Error('A group requires at least two nodes')
  const parentId = nodes[0].parentId
  if (nodes.some((n) => n.parentId !== parentId))
    throw new Error('Grouped nodes must have the same parent')
  const padding = 28
  const left = Math.min(...nodes.map((node) => node.x))
  const top = Math.min(...nodes.map((node) => node.y))
  const right = Math.max(...nodes.map((node) => node.x + node.width))
  const bottom = Math.max(...nodes.map((node) => node.y + node.height))
  const groupId = uniqueId(
    'group',
    new Set([...graph.nodes, ...graph.edges].map((n) => n.id)),
  )
  const group: FlowNode = {
    id: groupId,
    parentId,
    label,
    kind: 'group',
    x: left - padding,
    y: top - padding - 16,
    width: right - left + padding * 2,
    height: bottom - top + padding * 2 + 16,
    color,
  }
  return {
    graph: {
      nodes: [
        group,
        ...graph.nodes.map((node) =>
          selected.has(node.id) ? { ...node, parentId: groupId } : node,
        ),
      ],
      edges: [...graph.edges],
    },
    groupId,
  }
}

export function ungroupNodes(graph: Graph, groupId: string): Graph {
  const group = graph.nodes.find((node) => node.id === groupId)
  if (!group || group.kind !== 'group')
    throw new Error(`Unknown group: ${groupId}`)
  return {
    nodes: graph.nodes
      .filter((node) => node.id !== groupId)
      .map((node) =>
        node.parentId === groupId
          ? group.parentId
            ? { ...node, parentId: group.parentId }
            : withoutParent(node)
          : node,
      ),
    edges: graph.edges.filter(
      (e) => e.source !== groupId && e.target !== groupId,
    ),
  }
}

export function collapseGroup(
  collapsedGroupIds: ReadonlySet<string>,
  groupId: string,
): Set<string> {
  return new Set([...collapsedGroupIds, groupId])
}

export function expandGroup(
  collapsedGroupIds: ReadonlySet<string>,
  groupId: string,
): Set<string> {
  const next = new Set(collapsedGroupIds)
  next.delete(groupId)
  return next
}

export function getVisibleGraph(
  graph: Graph,
  collapsedGroupIds: ReadonlySet<string>,
): Graph {
  const parents = new Map(graph.nodes.map((n) => [n.id, n.parentId]))
  const hidden = new Set(
    graph.nodes
      .filter((node) => {
        let parent = node.parentId
        while (parent) {
          if (collapsedGroupIds.has(parent)) return true
          parent = parents.get(parent)
        }
        return false
      })
      .map((n) => n.id),
  )
  return {
    nodes: graph.nodes.filter((node) => !hidden.has(node.id)),
    edges: graph.edges.filter(
      (edge) => !hidden.has(edge.source) && !hidden.has(edge.target),
    ),
  }
}

function withoutParent(node: FlowNode): FlowNode {
  const { parentId: _parentId, ...rest } = node
  return rest
}

export function validateGraphReferences(graph: Graph): void {
  const nodeIds = new Set<string>()
  for (const node of graph.nodes) {
    if (nodeIds.has(node.id)) throw new Error(`Duplicate node id: ${node.id}`)
    nodeIds.add(node.id)
  }
  const edgeIds = new Set<string>()
  for (const edge of graph.edges) {
    if (nodeIds.has(edge.id))
      throw new Error('Node and edge share an internal id: ' + edge.id)
    if (edgeIds.has(edge.id)) throw new Error(`Duplicate edge id: ${edge.id}`)
    edgeIds.add(edge.id)
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      throw new Error(`Edge ${edge.id} references an unknown node`)
    }
  }
  const parents = new Map(graph.nodes.map((n) => [n.id, n.parentId]))
  const checked = new Set<string>()
  for (const node of graph.nodes) {
    const chain = new Set<string>()
    let id: string | undefined = node.id
    while (id !== undefined && !checked.has(id)) {
      if (chain.has(id)) throw new Error('Node parent cycle at ' + id)
      chain.add(id)
      id = parents.get(id)
    }
    for (const entry of chain) checked.add(entry)
  }
  for (const node of graph.nodes) {
    if (node.parentId && !nodeIds.has(node.parentId)) {
      throw new Error(`Node ${node.id} references an unknown parent`)
    }
  }
}

function assertNode(value: unknown, path: string): asserts value is FlowNode {
  if (!isRecord(value)) throw new Error(`${path} must be an object`)
  if (typeof value.label !== 'string')
    throw new Error(path + '.label must be a string')
  for (const field of ['id', 'kind', 'color']) {
    if (typeof value[field] !== 'string' || value[field].length === 0) {
      throw new Error(`${path}.${field} must be a non-empty string`)
    }
  }
  for (const field of ['x', 'y', 'width', 'height']) {
    if (typeof value[field] !== 'number' || !Number.isFinite(value[field])) {
      throw new Error(`${path}.${field} must be a finite number`)
    }
  }
  const width = value.width
  const height = value.height
  if (typeof width !== 'number' || typeof height !== 'number') {
    throw new Error(`${path} dimensions must be numbers`)
  }
  if (width <= 0 || height <= 0)
    throw new Error(`${path} dimensions must be positive`)
  if (value.parentId !== undefined && typeof value.parentId !== 'string') {
    throw new Error(`${path}.parentId must be a string`)
  }
  if (value.stroke !== undefined) {
    if (!Array.isArray(value.stroke) || value.stroke.length < 2) {
      throw new Error(`${path}.stroke must contain at least two points`)
    }
    value.stroke.forEach((point, index) => {
      if (
        !isRecord(point) ||
        typeof point.x !== 'number' ||
        typeof point.y !== 'number' ||
        !Number.isFinite(point.x) ||
        !Number.isFinite(point.y) ||
        point.x < 0 ||
        point.x > 1 ||
        point.y < 0 ||
        point.y > 1
      ) {
        throw new Error(
          `${path}.stroke[${index}] must use normalized coordinates`,
        )
      }
      if (
        point.pressure !== undefined &&
        (typeof point.pressure !== 'number' ||
          !Number.isFinite(point.pressure) ||
          point.pressure < 0 ||
          point.pressure > 1)
      )
        throw new Error(
          `${path}.stroke[${index}].pressure must be between zero and one`,
        )
    })
  }
  if (value.freeflow !== undefined) {
    if (!isRecord(value.freeflow) || Array.isArray(value.freeflow)) {
      throw new Error(`${path}.freeflow must be an object`)
    }
    for (const flag of [
      'selectable',
      'deletable',
      'draggable',
      'connectable',
      'focusable',
      'hidden',
    ]) {
      if (
        value.freeflow[flag] !== undefined &&
        typeof value.freeflow[flag] !== 'boolean'
      ) {
        throw new Error(`${path}.freeflow.${flag} must be a boolean`)
      }
    }
  }
}

function assertEdge(value: unknown, path: string): asserts value is FlowEdge {
  if (!isRecord(value)) throw new Error(`${path} must be an object`)
  for (const field of ['id', 'source', 'target', 'label']) {
    if (typeof value[field] !== 'string')
      throw new Error(`${path}.${field} must be a string`)
  }
  if (
    typeof value.type !== 'string' ||
    !EDGE_TYPES.has(value.type as FlowEdge['type'])
  ) {
    throw new Error(`${path}.type is invalid`)
  }
  if (value.points !== undefined) {
    if (!Array.isArray(value.points))
      throw new Error(`${path}.points must be an array`)
    value.points.forEach((point, index) => {
      if (
        !isRecord(point) ||
        typeof point.x !== 'number' ||
        typeof point.y !== 'number'
      ) {
        throw new Error(
          `${path}.points[${index}] must contain numeric coordinates`,
        )
      }
    })
  }
  if (value.freeflow !== undefined) {
    if (!isRecord(value.freeflow) || Array.isArray(value.freeflow)) {
      throw new Error(`${path}.freeflow must be an object`)
    }
    for (const flag of [
      'selectable',
      'deletable',
      'focusable',
      'hidden',
      'animated',
    ]) {
      if (
        value.freeflow[flag] !== undefined &&
        typeof value.freeflow[flag] !== 'boolean'
      ) {
        throw new Error(`${path}.freeflow.${flag} must be a boolean`)
      }
    }
    for (const handle of ['sourceHandle', 'targetHandle']) {
      const handleValue = value.freeflow[handle]
      if (
        handleValue !== undefined &&
        handleValue !== null &&
        typeof handleValue !== 'string'
      ) {
        throw new Error(`${path}.freeflow.${handle} must be a string or null`)
      }
    }
  }
}

export function requiredMap<K, V>(map: ReadonlyMap<K, V>, key: K): V {
  const value = map.get(key)
  if (value === undefined)
    throw new Error(`Missing mapped value: ${String(key)}`)
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
