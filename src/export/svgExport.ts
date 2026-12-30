import { strokePath } from '../freeflow/canvas/whiteboardGeometry.ts'
import { anchors } from '../editor/nodeHandles.ts'
import { edgeRoute, routePath } from '../freeflow/canvas/edgeGeometry.ts'
import { shapePath } from '../editor/shapes.ts'
import type { FlowEdge, FlowNode, Graph } from '../freeflow/canvas/model.ts'

const padding = 64

interface GraphBounds {
  minX: number
  minY: number
  width: number
  height: number
}

function assertFiniteNumber(value: number, path: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`${path} must be a finite number`)
  }
}

function assertNonEmptyString(value: string, path: string): void {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${path} must be a non-empty string`)
  }
}

function assertString(value: string, path: string): void {
  if (typeof value !== 'string') {
    throw new Error(`${path} must be a string`)
  }
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function validateColor(color: string, path: string): void {
  const isSafeColor =
    /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{1,32}|rgba?\([0-9.%,\s]+\)|hsla?\([0-9.%\s,]+\))$/.test(
      color,
    )

  if (!isSafeColor) {
    throw new Error(`${path} must be a CSS color literal`)
  }
}

function validateNode(node: FlowNode, index: number): void {
  const path = `nodes[${index}]`
  assertNonEmptyString(node.id, `${path}.id`)
  assertString(node.label, `${path}.label`)
  assertNonEmptyString(node.kind, `${path}.kind`)
  assertFiniteNumber(node.x, `${path}.x`)
  assertFiniteNumber(node.y, `${path}.y`)
  assertFiniteNumber(node.width, `${path}.width`)
  assertFiniteNumber(node.height, `${path}.height`)
  validateColor(node.color, `${path}.color`)

  if (node.width <= 0 || node.height <= 0) {
    throw new Error(`${path} dimensions must be greater than zero`)
  }
}

function validateEdge(
  edge: FlowEdge,
  index: number,
  nodeIds: Set<string>,
): void {
  const path = `edges[${index}]`
  assertNonEmptyString(edge.id, `${path}.id`)
  assertNonEmptyString(edge.source, `${path}.source`)
  assertNonEmptyString(edge.target, `${path}.target`)
  assertString(edge.label, `${path}.label`)

  if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
    throw new Error(`${path} must connect existing nodes`)
  }

  if (
    edge.type !== 'bezier' &&
    edge.type !== 'straight' &&
    edge.type !== 'step'
  ) {
    throw new Error(`${path}.type must be bezier, straight, or step`)
  }

  edge.points?.forEach((point, pointIndex) => {
    assertFiniteNumber(point.x, `${path}.points[${pointIndex}].x`)
    assertFiniteNumber(point.y, `${path}.points[${pointIndex}].y`)
  })
}

function validateGraph(graph: Graph): void {
  if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    throw new Error('Graph must contain nodes and edges arrays')
  }

  if (graph.nodes.length === 0) {
    throw new Error('Graph must contain at least one node to export')
  }

  const nodeIds = new Set<string>()
  graph.nodes.forEach((node, index) => {
    validateNode(node, index)
    if (nodeIds.has(node.id)) {
      throw new Error(`nodes[${index}].id must be unique`)
    }
    nodeIds.add(node.id)
  })
  graph.edges.forEach((edge, index) => validateEdge(edge, index, nodeIds))
}

function getBounds(nodes: FlowNode[], edges: FlowEdge[]): GraphBounds {
  const points = edges.flatMap((edge) => edge.points ?? [])
  const minX =
    Math.min(...nodes.map((node) => node.x), ...points.map((p) => p.x)) -
    padding
  const minY =
    Math.min(...nodes.map((node) => node.y), ...points.map((p) => p.y)) -
    padding
  const maxX =
    Math.max(
      ...nodes.map((node) => node.x + node.width),
      ...points.map((p) => p.x),
    ) + padding
  const maxY =
    Math.max(
      ...nodes.map((node) => node.y + node.height),
      ...points.map((p) => p.y),
    ) + padding

  return {
    minX,
    minY,
    width: Math.ceil(maxX - minX),
    height: Math.ceil(maxY - minY),
  }
}

function sourceAnchor(node: FlowNode): { x: number; y: number } {
  return { x: node.x + node.width, y: node.y + node.height / 2 }
}

function targetAnchor(node: FlowNode): { x: number; y: number } {
  return { x: node.x, y: node.y + node.height / 2 }
}

function edgeLabelPosition(
  edge: FlowEdge,
  source: FlowNode,
  target: FlowNode,
): { x: number; y: number } {
  if (edge.points && edge.points.length > 0) {
    const middlePoint = edge.points[Math.floor(edge.points.length / 2)]
    return middlePoint
  }

  const start = sourceAnchor(source)
  const end = targetAnchor(target)
  return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
}

function renderNode(node: FlowNode): string {
  const fill = escapeXml(node.color)
  const labelX = node.x + node.width / 2
  const labelY = node.y + node.height / 2 + 5

  const path = shapePath(node.kind)
  if (path)
    return `<g data-node-id="${escapeXml(node.id)}"><svg x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${path}" fill="${fill}"/></svg><text x="${labelX}" y="${labelY}" text-anchor="middle">${escapeXml(node.label)}</text></g>`
  if (node.kind === 'drawing' && node.stroke) {
    const points = node.stroke.map((p) => {
      assertFiniteNumber(p.x, 'stroke.x')
      assertFiniteNumber(p.y, 'stroke.y')
      return {
        ...p,
        x: node.x + p.x * node.width,
        y: node.y + p.y * node.height,
      }
    })
    return `<path data-node-id="${escapeXml(node.id)}" d="${strokePath(points)}" fill="${fill}"/>`
  }
  if (node.kind === 'condition') {
    const centerX = node.x + node.width / 2
    const centerY = node.y + node.height / 2
    const points = `${centerX},${node.y} ${node.x + node.width},${centerY} ${centerX},${node.y + node.height} ${node.x},${centerY}`
    return `<g data-node-id="${escapeXml(node.id)}"><polygon points="${points}" fill="${fill}" stroke="#293038" stroke-width="1.5"/><text x="${labelX}" y="${labelY}" text-anchor="middle">${escapeXml(node.label)}</text></g>`
  }

  if (node.kind === 'note') {
    return `<g data-node-id="${escapeXml(node.id)}"><path d="M ${node.x} ${node.y} H ${node.x + node.width - 20} L ${node.x + node.width} ${node.y + 20} V ${node.y + node.height} H ${node.x} Z" fill="${fill}" stroke="#293038" stroke-width="1.5"/><path d="M ${node.x + node.width - 20} ${node.y} V ${node.y + 20} H ${node.x + node.width}" fill="none" stroke="#293038" stroke-width="1.5"/><text x="${labelX}" y="${labelY}" text-anchor="middle">${escapeXml(node.label)}</text></g>`
  }

  const cornerRadius =
    node.kind === 'trigger' || node.kind === 'output' ? node.height / 2 : 10
  return `<g data-node-id="${escapeXml(node.id)}"><rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="${cornerRadius}" fill="${fill}" stroke="#293038" stroke-width="1.5"/><text x="${labelX}" y="${labelY}" text-anchor="middle">${escapeXml(node.label)}</text></g>`
}

function renderEdge(edge: FlowEdge, nodesById: Map<string, FlowNode>): string {
  const source = nodesById.get(edge.source)
  const target = nodesById.get(edge.target)

  if (!source || !target) {
    throw new Error(`Edge ${edge.id} references a missing node`)
  }

  const endpoint = (n: FlowNode, type: 'source' | 'target') => {
    const handles = anchors(n).filter((h) => h.type === type),
      id = edge.freeflow?.[type + 'Handle']
    return handles.find((h) => h.id === id) ?? handles[0]
  }
  const from = endpoint(source, 'source'),
    to = endpoint(target, 'target')
  const path = routePath(
    edgeRoute(
      edge,
      source,
      target,
      Array.from(nodesById.values()),
      from,
      to,
      from?.position,
      to?.position,
    ),
  )
  const labelPosition = edgeLabelPosition(edge, source, target)
  const label =
    edge.label.length === 0
      ? ''
      : `<text class="freeflow-edge-label" x="${labelPosition.x}" y="${labelPosition.y - 8}" text-anchor="middle">${escapeXml(edge.label)}</text>`
  return `<g data-edge-id="${escapeXml(edge.id)}"><path d="${path}" class="freeflow-edge" marker-end="url(#freeflow-arrow)"/>${label}</g>`
}

export function createSvg(graph: Graph): { svg: string; bounds: GraphBounds } {
  validateGraph(graph)
  const hidden = new Set(
    graph.nodes.filter((n) => n.freeflow?.hidden === true).map((n) => n.id),
  )
  graph = {
    nodes: graph.nodes.filter((n) => !hidden.has(n.id)),
    edges: graph.edges.filter(
      (e) =>
        e.freeflow?.hidden !== true &&
        !hidden.has(e.source) &&
        !hidden.has(e.target),
    ),
  }
  if (!graph.nodes.length)
    throw new Error('Graph requires a visible node to export')
  const bounds = getBounds(graph.nodes, graph.edges)
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]))
  const edges = graph.edges.map((edge) => renderEdge(edge, nodesById)).join('')
  const nodes = graph.nodes.map(renderNode).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bounds.width}" height="${bounds.height}" viewBox="${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}" role="img" aria-label="Workflow diagram"><defs><marker id="freeflow-arrow" markerUnits="userSpaceOnUse" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" orient="auto-start-reverse"><path d="M1,1.5 L9,5 L1,8.5 z" fill="#4b5563"/></marker><style>.freeflow-edge{fill:none;stroke:#4b5563;stroke-width:2}.freeflow-edge-label,text{fill:#18212b;font-family:Inter,Arial,sans-serif;font-size:14px}.freeflow-edge-label{paint-order:stroke;stroke:#ffffff;stroke-width:5px;stroke-linejoin:round}</style></defs><rect x="${bounds.minX}" y="${bounds.minY}" width="${bounds.width}" height="${bounds.height}" fill="#f8fafc"/>${edges}${nodes}</svg>`

  return { svg, bounds }
}

/** Returns a self-contained, XML-escaped SVG representation of a graph. */
export function exportSvg(graph: Graph): string {
  return createSvg(graph).svg
}
