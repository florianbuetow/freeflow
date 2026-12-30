import dagre from '@dagrejs/dagre'
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationNodeDatum,
} from 'd3-force'
import {
  requiredMap,
  validateGraphReferences,
  type FlowEdge,
  type FlowNode,
  type Graph,
  type LayoutOptions,
  type Point,
} from '../freeflow/canvas/model'

export type { LayoutOptions }

export function layoutGraph(graph: Graph, options: LayoutOptions): Graph {
  validateGraphReferences(graph)
  if (
    ![
      options.nodeGap,
      options.rankGap,
      options.origin.x,
      options.origin.y,
    ].every(Number.isFinite) ||
    options.nodeGap < 0 ||
    options.rankGap < 0
  )
    throw new Error(
      'Layout gaps and origin must be finite and gaps nonnegative',
    )
  const nodes = graph.nodes.map((node) => ({ ...node }))
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const children = new Map<string | undefined, FlowNode[]>()
  for (const node of nodes) {
    const siblings = children.get(node.parentId)
    if (siblings) siblings.push(node)
    else children.set(node.parentId, [node])
  }
  const descendants = (id: string): FlowNode[] => [
    ...(children.get(id) ?? []).flatMap((node) => [
      node,
      ...descendants(node.id),
    ]),
  ]
  const moveTree = (node: FlowNode, point: Point) => {
    const dx = point.x - node.x,
      dy = point.y - node.y
    node.x = point.x
    node.y = point.y
    for (const child of descendants(node.id)) {
      child.x += dx
      child.y += dy
    }
  }
  const directChild = (id: string, parentId: string | undefined) => {
    let node = byId.get(id)
    if (!node) return undefined
    while (node.parentId !== parentId) {
      if (!node.parentId) return undefined
      node = byId.get(node.parentId)
      if (!node) return undefined
    }
    return node.id
  }
  const siblingEdges = (parentId: string | undefined) =>
    graph.edges
      .map((edge) => ({
        ...edge,
        source: directChild(edge.source, parentId) ?? edge.source,
        target: directChild(edge.target, parentId) ?? edge.target,
      }))
      .filter((edge) => edge.source !== edge.target)
  const positionsFor = (
    siblings: FlowNode[],
    edges: FlowEdge[],
    origin: Point,
  ) =>
    options.mode === 'ranked'
      ? rankedPositions(siblings, edges, { ...options, origin })
      : options.mode === 'grid'
        ? gridPositions(siblings, { ...options, origin })
        : options.mode === 'radial'
          ? radialPositions(siblings, { ...options, origin })
          : forcePositions(siblings, edges, { ...options, origin })
  const depth = (node: FlowNode) => {
    let value = 0,
      parent = node.parentId
    while (parent) {
      value += 1
      parent = byId.get(parent)?.parentId
    }
    return value
  }
  const groups = nodes
    .filter((node) => children.has(node.id))
    .sort((a, b) => depth(b) - depth(a))
  const padding = 36,
    header = 16
  for (const group of groups) {
    const members = children.get(group.id) ?? []
    if (!members.length) continue
    const positions = positionsFor(members, siblingEdges(group.id), {
      x: group.x + padding,
      y: group.y + padding + header,
    })
    for (const member of members)
      moveTree(member, requiredMap(positions, member.id))
    const left = Math.min(...members.map((node) => node.x))
    const top = Math.min(...members.map((node) => node.y))
    const right = Math.max(...members.map((node) => node.x + node.width))
    const bottom = Math.max(...members.map((node) => node.y + node.height))
    group.x = left - padding
    group.y = top - padding - header
    group.width = right - left + padding * 2
    group.height = bottom - top + padding * 2 + header
  }
  const topLevel = children.get(undefined) ?? []
  const positions = positionsFor(
    topLevel,
    siblingEdges(undefined),
    options.origin,
  )
  for (const node of topLevel) moveTree(node, requiredMap(positions, node.id))
  const originalById = new Map(graph.nodes.map((node) => [node.id, node]))
  return {
    nodes,
    edges: graph.edges.map((edge) => ({
      ...edge,
      points: remapEdgePoints(edge, originalById, byId),
    })),
  }
}

function remapEdgePoints(
  edge: FlowEdge,
  before: ReadonlyMap<string, FlowNode>,
  after: ReadonlyMap<string, FlowNode>,
) {
  if (!edge.points?.length) return edge.points?.map((point) => ({ ...point }))
  const oldSource = requiredMap(before, edge.source),
    oldTarget = requiredMap(before, edge.target),
    newSource = requiredMap(after, edge.source),
    newTarget = requiredMap(after, edge.target)
  const center = (node: FlowNode) => ({
    x: node.x + node.width / 2,
    y: node.y + node.height / 2,
  })
  const sourceBefore = center(oldSource),
    targetBefore = center(oldTarget),
    sourceDelta = {
      x: center(newSource).x - sourceBefore.x,
      y: center(newSource).y - sourceBefore.y,
    },
    targetDelta = {
      x: center(newTarget).x - targetBefore.x,
      y: center(newTarget).y - targetBefore.y,
    }
  const path = [sourceBefore, ...edge.points, targetBefore]
  const lengths = [0]
  for (let index = 1; index < path.length; index += 1)
    lengths.push(
      lengths[index - 1] +
        Math.hypot(
          path[index].x - path[index - 1].x,
          path[index].y - path[index - 1].y,
        ),
    )
  const total = lengths.at(-1) ?? 0
  return edge.points.map((point, index) => {
    const progress = total
      ? lengths[index + 1] / total
      : (index + 1) / (path.length - 1)
    return {
      x: point.x + sourceDelta.x * (1 - progress) + targetDelta.x * progress,
      y: point.y + sourceDelta.y * (1 - progress) + targetDelta.y * progress,
    }
  })
}

function rankedPositions(
  nodes: FlowNode[],
  edges: FlowEdge[],
  options: LayoutOptions,
): Map<string, Point> {
  const layout = new dagre.graphlib.Graph()
  layout.setGraph({
    rankdir: options.direction === 'left-to-right' ? 'LR' : 'TB',
    nodesep: options.nodeGap,
    ranksep: options.rankGap,
  })
  layout.setDefaultEdgeLabel(() => ({}))
  for (const node of nodes)
    layout.setNode(node.id, { width: node.width, height: node.height })
  for (const edge of edges)
    if (layout.hasNode(edge.source) && layout.hasNode(edge.target))
      layout.setEdge(edge.source, edge.target)
  dagre.layout(layout)
  return normalizePositions(
    nodes,
    new Map(
      nodes.map((node) => {
        const point = layout.node(node.id)
        if (!point) throw new Error(`Dagre omitted node ${node.id}`)
        return [
          node.id,
          { x: point.x - node.width / 2, y: point.y - node.height / 2 },
        ]
      }),
    ),
    options.origin,
  )
}

function gridPositions(
  nodes: FlowNode[],
  options: LayoutOptions,
): Map<string, Point> {
  const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length)))
  const cellWidth = Math.max(0, ...nodes.map((n) => n.width)) + options.rankGap,
    cellHeight = Math.max(0, ...nodes.map((n) => n.height)) + options.nodeGap
  const horizontal = options.direction === 'left-to-right'
  return new Map(
    nodes.map((n, i) => [
      n.id,
      {
        x:
          options.origin.x +
          (horizontal ? i % columns : Math.floor(i / columns)) * cellWidth,
        y:
          options.origin.y +
          (horizontal ? Math.floor(i / columns) : i % columns) * cellHeight,
      },
    ]),
  )
}

function radialPositions(
  nodes: FlowNode[],
  options: LayoutOptions,
): Map<string, Point> {
  const diameter = Math.max(
    0,
    ...nodes.map((node) => Math.hypot(node.width, node.height)),
  )
  // Adjacent node centers are one chord apart, including on two-node rings.
  const radius =
    nodes.length < 2
      ? 0
      : Math.max(
          options.rankGap,
          (diameter + options.nodeGap) / (2 * Math.sin(Math.PI / nodes.length)),
        )
  const positions = new Map(
    nodes.map((node, index) => {
      const angle =
        nodes.length === 1
          ? 0
          : (index / nodes.length) * Math.PI * 2 - Math.PI / 2
      return [
        node.id,
        {
          x: Math.cos(angle) * radius - node.width / 2,
          y: Math.sin(angle) * radius - node.height / 2,
        },
      ]
    }),
  )
  return normalizePositions(nodes, positions, options.origin)
}

function forcePositions(
  nodes: FlowNode[],
  edges: FlowEdge[],
  options: LayoutOptions,
): Map<string, Point> {
  if (!nodes.length) return new Map()
  type ForceNode = SimulationNodeDatum & {
    id: string
    radius: number
    width: number
    height: number
  }
  const seed = radialPositions(nodes, { ...options, origin: { x: 0, y: 0 } })
  const simulationNodes: ForceNode[] = nodes.map((node) => {
    const point = requiredMap(seed, node.id)
    return {
      id: node.id,
      width: node.width,
      height: node.height,
      radius: Math.hypot(node.width, node.height) / 2 + options.nodeGap / 2,
      x: point.x + node.width / 2,
      y: point.y + node.height / 2,
    }
  })
  const ids = new Set(nodes.map((node) => node.id))
  const links = edges
    .filter((edge) => ids.has(edge.source) && ids.has(edge.target))
    .map((edge) => ({ source: edge.source, target: edge.target }))
  const simulation = forceSimulation(simulationNodes)
    .force(
      'link',
      forceLink<ForceNode, (typeof links)[number]>(links)
        .id((node) => node.id)
        .distance(options.rankGap),
    )
    .force(
      'charge',
      forceManyBody().strength(-Math.max(120, options.nodeGap * 6)),
    )
    .force(
      'collision',
      forceCollide<ForceNode>().radius((node) => node.radius),
    )
    .force('center', forceCenter(0, 0))
    .stop()
  simulation.tick(240)
  return normalizePositions(
    nodes,
    new Map(
      simulationNodes.map((node) => [
        node.id,
        {
          x: (node.x ?? 0) - node.width / 2,
          y: (node.y ?? 0) - node.height / 2,
        },
      ]),
    ),
    options.origin,
  )
}

function normalizePositions(
  nodes: FlowNode[],
  positions: Map<string, Point>,
  origin: Point,
) {
  const minX = Math.min(
    ...nodes.map((node) => requiredMap(positions, node.id).x),
  )
  const minY = Math.min(
    ...nodes.map((node) => requiredMap(positions, node.id).y),
  )
  return new Map(
    nodes.map((node) => {
      const point = requiredMap(positions, node.id)
      return [
        node.id,
        { x: point.x - minX + origin.x, y: point.y - minY + origin.y },
      ]
    }),
  )
}
