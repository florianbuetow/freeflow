import dagre from '@dagrejs/dagre'
import { hierarchy, tree } from 'd3-hierarchy'
import type {
  ElkEdgeSection,
  ElkExtendedEdge,
  ElkNode,
} from 'elkjs/lib/elk.bundled.js'
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationNodeDatum,
} from 'd3-force'
import type { FlowEdge, FlowNode, Graph, Point } from '../freeflow/canvas/model'

export type LayoutEngine = 'dagre' | 'hierarchy' | 'elk'
export type LayoutDirection =
  'left-to-right' | 'top-to-bottom' | 'right-to-left' | 'bottom-to-top'

export interface EngineLayoutOptions {
  engine: LayoutEngine
  direction: LayoutDirection
  nodeGap: number
  rankGap: number
  origin: Point
}

let elkPromise:
  | Promise<
      InstanceType<(typeof import('elkjs/lib/elk.bundled.js'))['default']>
    >
  | undefined

async function elkEngine() {
  elkPromise ??= import('elkjs/lib/elk.bundled.js').then(
    ({ default: Constructor }) => new Constructor(),
  )
  return elkPromise
}

function validate(graph: Graph, options: EngineLayoutOptions) {
  if (
    ![options.nodeGap, options.rankGap].every(
      (value) => Number.isFinite(value) && value >= 0,
    )
  )
    throw new Error('Layout gaps must be finite and nonnegative')
  const ids = new Set(graph.nodes.map((node) => node.id))
  for (const edge of graph.edges)
    if (!ids.has(edge.source) || !ids.has(edge.target))
      throw new Error(`Layout edge ${edge.id} references an unknown node`)
}

function dagreRankDirection(direction: LayoutDirection) {
  return direction === 'left-to-right'
    ? 'LR'
    : direction === 'right-to-left'
      ? 'RL'
      : direction === 'bottom-to-top'
        ? 'BT'
        : 'TB'
}

export function layoutWithDagre(
  graph: Graph,
  options: Omit<EngineLayoutOptions, 'engine'>,
): Graph {
  validate(graph, { ...options, engine: 'dagre' })
  const layout = new dagre.graphlib.Graph({ compound: true })
  layout.setGraph({
    rankdir: dagreRankDirection(options.direction),
    nodesep: options.nodeGap,
    ranksep: options.rankGap,
    marginx: options.origin.x,
    marginy: options.origin.y,
  })
  layout.setDefaultEdgeLabel(() => ({}))
  for (const node of graph.nodes)
    layout.setNode(node.id, { width: node.width, height: node.height })
  for (const node of graph.nodes)
    if (node.parentId) layout.setParent(node.id, node.parentId)
  for (const edge of graph.edges) layout.setEdge(edge.source, edge.target)
  dagre.layout(layout)
  return {
    nodes: graph.nodes.map((node) => {
      const position = layout.node(node.id)
      if (!position) throw new Error(`Dagre omitted node ${node.id}`)
      return {
        ...node,
        x: position.x - node.width / 2,
        y: position.y - node.height / 2,
      }
    }),
    edges: graph.edges.map((edge) => ({ ...edge, points: undefined })),
  }
}

interface TreeDatum {
  node: FlowNode
  children: TreeDatum[]
  virtual?: boolean
}

function hierarchyRoot(graph: Graph): TreeDatum {
  if (graph.nodes.some((node) => node.parentId))
    throw new Error(
      'D3 hierarchy layout does not support group parentId values',
    )
  const parents = new Map(graph.nodes.map((node) => [node.id, [] as string[]]))
  const children = new Map(graph.nodes.map((node) => [node.id, [] as string[]]))
  for (const edge of graph.edges) {
    parents.get(edge.target)?.push(edge.source)
    children.get(edge.source)?.push(edge.target)
  }
  const multiple = [...parents].find(([, values]) => values.length > 1)
  if (multiple)
    throw new Error(
      `D3 hierarchy requires one parent per node; ${multiple[0]} has multiple parents`,
    )
  const roots = graph.nodes.filter((node) => !parents.get(node.id)?.length)
  if (!roots.length) throw new Error('D3 hierarchy requires an acyclic graph')
  const visiting = new Set<string>(),
    visited = new Set<string>(),
    byId = new Map(graph.nodes.map((node) => [node.id, node]))
  function build(id: string): TreeDatum {
    if (visiting.has(id))
      throw new Error('D3 hierarchy requires an acyclic graph')
    visiting.add(id)
    const node = byId.get(id)
    if (!node) throw new Error(`Unknown hierarchy node ${id}`)
    const value = {
      node,
      children: (children.get(id) ?? []).map(build),
    }
    visiting.delete(id)
    visited.add(id)
    return value
  }
  const root =
    roots.length === 1
      ? build(roots[0].id)
      : {
          virtual: true,
          node: {
            id: '__d3_virtual_root__',
            label: '',
            kind: 'group',
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            color: 'transparent',
          },
          children: roots.map((node) => build(node.id)),
        }
  if (visited.size !== graph.nodes.length)
    throw new Error('D3 hierarchy graph contains a disconnected cycle')
  return root
}

export function layoutWithD3Hierarchy(
  graph: Graph,
  options: Omit<EngineLayoutOptions, 'engine'>,
): Graph {
  validate(graph, { ...options, engine: 'hierarchy' })
  const horizontal =
    options.direction === 'left-to-right' ||
    options.direction === 'right-to-left'
  const root = hierarchy(hierarchyRoot(graph), (datum) => datum.children)
  const maxWidth = Math.max(...graph.nodes.map((node) => node.width))
  const maxHeight = Math.max(...graph.nodes.map((node) => node.height))
  const cross = horizontal
    ? maxHeight + options.nodeGap
    : maxWidth + options.nodeGap
  const depth = horizontal
    ? maxWidth + options.rankGap
    : maxHeight + options.rankGap
  tree<TreeDatum>().nodeSize([cross, depth])(root)
  const coordinate = (value: number | undefined, id: string) => {
    if (value === undefined) throw new Error(`D3 omitted coordinates for ${id}`)
    return value
  }
  const real = root.descendants().filter((item) => !item.data.virtual)
  const minCross = Math.min(
    ...real.map((node) => coordinate(node.x, node.data.node.id)),
  )
  const minDepth = Math.min(
    ...real.map((item) => coordinate(item.y, item.data.node.id)),
  )
  const realMaxDepth = Math.max(
    ...real.map((item) => coordinate(item.y, item.data.node.id)),
  )
  const positions = new Map<string, Point>()
  for (const item of real) {
    const itemX = coordinate(item.x, item.data.node.id)
    const itemY = coordinate(item.y, item.data.node.id)
    const primary =
      options.direction === 'right-to-left' ||
      options.direction === 'bottom-to-top'
        ? realMaxDepth - itemY
        : itemY - minDepth
    positions.set(
      item.data.node.id,
      horizontal
        ? {
            x: options.origin.x + primary,
            y: options.origin.y + itemX - minCross,
          }
        : {
            x: options.origin.x + itemX - minCross,
            y: options.origin.y + primary,
          },
    )
  }
  return {
    nodes: graph.nodes.map((node) => ({
      ...node,
      ...positions.get(node.id)!,
    })),
    edges: graph.edges.map((edge) => ({ ...edge, points: undefined })),
  }
}

function elkDirection(direction: LayoutDirection) {
  return direction === 'left-to-right'
    ? 'RIGHT'
    : direction === 'right-to-left'
      ? 'LEFT'
      : direction === 'bottom-to-top'
        ? 'UP'
        : 'DOWN'
}

function elkSide(direction: LayoutDirection, source: boolean) {
  if (direction === 'left-to-right') return source ? 'EAST' : 'WEST'
  if (direction === 'right-to-left') return source ? 'WEST' : 'EAST'
  if (direction === 'bottom-to-top') return source ? 'NORTH' : 'SOUTH'
  return source ? 'SOUTH' : 'NORTH'
}

function handleId(edge: FlowEdge, source: boolean) {
  const key = source ? 'sourceHandle' : 'targetHandle'
  const raw = edge.freeflow?.[key]
  return typeof raw === 'string' && raw.length ? raw : null
}

function elkNode(
  node: FlowNode,
  graph: Graph,
  options: EngineLayoutOptions,
  childrenByParent: ReadonlyMap<string, FlowNode[]>,
): ElkNode {
  const outgoing = graph.edges.flatMap((edge) =>
    edge.source === node.id && handleId(edge, true)
      ? [handleId(edge, true)!]
      : [],
  )
  const incoming = graph.edges.flatMap((edge) =>
    edge.target === node.id && handleId(edge, false)
      ? [handleId(edge, false)!]
      : [],
  )
  const ports = [
    ...new Set([
      ...outgoing.map((id) => `${node.id}:source:${id}`),
      ...incoming.map((id) => `${node.id}:target:${id}`),
    ]),
  ].map((id) => ({
    id,
    width: 8,
    height: 8,
    layoutOptions: {
      'elk.port.side': id.includes(':source:')
        ? elkSide(options.direction, true)
        : elkSide(options.direction, false),
    },
  }))
  const children = (childrenByParent.get(node.id) ?? []).map((child) =>
    elkNode(child, graph, options, childrenByParent),
  )
  return {
    id: node.id,
    width: node.width,
    height: node.height,
    ports,
    children,
    layoutOptions: {
      'elk.portConstraints': 'FIXED_ORDER',
      ...(children.length
        ? { 'elk.padding': '[top=30,left=20,bottom=20,right=20]' }
        : {}),
    },
  }
}

function elkEndpoint(edge: FlowEdge, source: boolean) {
  const node = source ? edge.source : edge.target
  const id = handleId(edge, source)
  return id ? `${node}:${source ? 'source' : 'target'}:${id}` : node
}

function sectionPoints(section: ElkEdgeSection): Point[] {
  return [
    section.startPoint,
    ...(section.bendPoints ?? []),
    section.endPoint,
  ].map(({ x, y }) => ({ x, y }))
}

async function elkLayout(
  graph: Graph,
  options: EngineLayoutOptions,
): Promise<Graph> {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  const childrenByParent = new Map<string, FlowNode[]>()
  for (const node of graph.nodes) {
    if (!node.parentId) continue
    if (!byId.has(node.parentId))
      throw new Error(
        `ELK node ${node.id} references unknown parent ${node.parentId}`,
      )
    childrenByParent.set(node.parentId, [
      ...(childrenByParent.get(node.parentId) ?? []),
      node,
    ])
  }
  for (const node of graph.nodes) {
    const seen = new Set([node.id])
    let parent = node.parentId
    while (parent) {
      if (seen.has(parent))
        throw new Error('ELK compound graph contains a parent cycle')
      seen.add(parent)
      parent = byId.get(parent)?.parentId
    }
  }
  const edges: ElkExtendedEdge[] = graph.edges.map((edge) => ({
    id: edge.id,
    sources: [elkEndpoint(edge, true)],
    targets: [elkEndpoint(edge, false)],
  }))
  const elk = await elkEngine()
  const result = await elk.layout({
    id: 'root',
    children: graph.nodes
      .filter((node) => !node.parentId)
      .map((node) => elkNode(node, graph, options, childrenByParent)),
    edges,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': elkDirection(options.direction),
      'elk.spacing.nodeNode': String(options.nodeGap),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(options.rankGap),
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.padding': `[top=${options.origin.y},left=${options.origin.x},bottom=0,right=0]`,
    },
  })
  const positions = new Map<
    string,
    { x: number; y: number; width?: number; height?: number }
  >()
  function collect(nodes: ElkNode[], offset: Point) {
    for (const node of nodes) {
      const position = {
        x: offset.x + (node.x ?? 0),
        y: offset.y + (node.y ?? 0),
        width: node.width,
        height: node.height,
      }
      positions.set(node.id, position)
      collect(node.children ?? [], position)
    }
  }
  collect(result.children ?? [], { x: 0, y: 0 })
  const routes = new Map(
    (result.edges ?? []).map((edge) => [
      edge.id,
      edge.sections?.flatMap(sectionPoints) ?? [],
    ]),
  )
  return {
    nodes: graph.nodes.map((node) => {
      const position = positions.get(node.id)
      if (!position) throw new Error(`ELK omitted node ${node.id}`)
      return {
        ...node,
        x: position.x,
        y: position.y,
        width: position.width ?? node.width,
        height: position.height ?? node.height,
      }
    }),
    edges: graph.edges.map((edge) => {
      const points = routes.get(edge.id) ?? []
      return {
        ...edge,
        points: points.length > 2 ? points.slice(1, -1) : undefined,
        type: points.length ? 'straight' : edge.type,
      }
    }),
  }
}

export async function layoutWithEngine(
  graph: Graph,
  options: EngineLayoutOptions,
): Promise<Graph> {
  validate(graph, options)
  if (!graph.nodes.length) return structuredClone(graph)
  if (options.engine === 'dagre') return layoutWithDagre(graph, options)
  if (options.engine === 'hierarchy')
    return layoutWithD3Hierarchy(graph, options)
  return elkLayout(graph, options)
}

interface ForceNode extends SimulationNodeDatum {
  id: string
  width: number
  height: number
}

export interface ForceLayoutOptions {
  strength: number
  distance: number
  ticks: number
  pinnedNodeIds: ReadonlySet<string>
}

/** Execute D3's force simulation synchronously for a deterministic number of ticks. */
export function layoutWithD3Force(
  graph: Graph,
  options: ForceLayoutOptions,
): Graph {
  if (
    !Number.isFinite(options.strength) ||
    !Number.isFinite(options.distance) ||
    options.strength < 0 ||
    options.distance < 0 ||
    !Number.isSafeInteger(options.ticks) ||
    options.ticks < 1
  )
    throw new Error(
      'D3 force options require finite nonnegative strength and distance and positive integer ticks',
    )
  const nodes: ForceNode[] = graph.nodes.map((node) => ({
    id: node.id,
    width: node.width,
    height: node.height,
    x: node.x + node.width / 2,
    y: node.y + node.height / 2,
    ...(options.pinnedNodeIds.has(node.id)
      ? {
          fx: node.x + node.width / 2,
          fy: node.y + node.height / 2,
        }
      : {}),
  }))
  const links = graph.edges.map((edge) => ({
    source: edge.source,
    target: edge.target,
  }))
  const simulation = forceSimulation(nodes)
    .force('charge', forceManyBody<ForceNode>().strength(-options.strength))
    .force(
      'link',
      forceLink<ForceNode, (typeof links)[number]>(links)
        .id((node) => node.id)
        .distance(options.distance),
    )
    .force(
      'collision',
      forceCollide<ForceNode>().radius(
        (node) => Math.hypot(node.width, node.height) / 2 + 8,
      ),
    )
    .force('center', forceCenter(400, 240))
    .stop()
  simulation.tick(options.ticks)
  const byId = new Map(nodes.map((node) => [node.id, node]))
  return {
    nodes: graph.nodes.map((node) => {
      const position = byId.get(node.id)
      if (!position || position.x === undefined || position.y === undefined)
        throw new Error(`D3 force omitted node ${node.id}`)
      return {
        ...node,
        x: position.x - node.width / 2,
        y: position.y - node.height / 2,
      }
    }),
    edges: graph.edges.map((edge) => ({ ...edge })),
  }
}
