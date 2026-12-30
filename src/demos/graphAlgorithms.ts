import type { CanvasHandle } from '../freeflow/canvas/Canvas'
import type { FlowNode, Graph } from '../freeflow/canvas/model'

export function verticalTreeHandles(nodes: FlowNode[]): CanvasHandle[] {
  return nodes.flatMap(({ id, x, y, width, height }) => [
    {
      nodeId: id,
      id: null,
      type: 'source',
      position: 'bottom',
      x: x + width / 2,
      y: y + height,
    },
    {
      nodeId: id,
      id: null,
      type: 'target',
      position: 'top',
      x: x + width / 2,
      y,
    },
  ])
}

function cloneGraph(graph: Graph): Graph {
  return {
    nodes: graph.nodes.map((node) => ({ ...node })),
    edges: graph.edges.map((edge) => ({
      ...edge,
      points: edge.points?.map((point) => ({ ...point })),
    })),
  }
}

function sortedChildren(graph: Graph): Map<string, string[]> {
  const children = new Map(graph.nodes.map((node) => [node.id, [] as string[]]))
  for (const edge of graph.edges) {
    const list = children.get(edge.source)
    if (!list) throw new Error(`Unknown source node ${edge.source}`)
    if (!children.has(edge.target))
      throw new Error(`Unknown target node ${edge.target}`)
    list.push(edge.target)
  }
  return children
}

export function visibleTree(
  graph: Graph,
  expanded: ReadonlySet<string>,
): Graph {
  const incoming = new Set(graph.edges.map((edge) => edge.target))
  const roots = graph.nodes
    .filter((node) => !incoming.has(node.id))
    .map((node) => node.id)
  const children = sortedChildren(graph)
  const visible = new Set<string>()
  const visit = (id: string) => {
    if (visible.has(id)) return
    visible.add(id)
    if (!expanded.has(id)) return
    for (const child of children.get(id) ?? []) visit(child)
  }
  roots.forEach(visit)
  return {
    nodes: graph.nodes.filter((node) => visible.has(node.id)),
    edges: graph.edges.filter(
      (edge) => visible.has(edge.source) && visible.has(edge.target),
    ),
  }
}

export function addTreeChild(graph: Graph, parentId: string): Graph {
  const parent = graph.nodes.find((node) => node.id === parentId)
  if (!parent) throw new Error(`Unknown parent node ${parentId}`)
  const id = uniqueId('node', new Set(graph.nodes.map((node) => node.id)))
  return {
    ...cloneGraph(graph),
    nodes: [
      ...graph.nodes,
      {
        id,
        label: 'New child',
        kind: 'process',
        x: parent.x + parent.width + 100,
        y: parent.y,
        width: 204,
        height: 74,
        color: '#dce8ff',
      },
    ],
    edges: [
      ...graph.edges,
      {
        id: uniqueId('edge', new Set(graph.edges.map((edge) => edge.id))),
        source: parentId,
        target: id,
        label: '',
        type: 'step',
      },
    ],
  }
}

export function insertTreeNode(
  graph: Graph,
  edgeId: string,
  node: Pick<FlowNode, 'label' | 'kind' | 'width' | 'height' | 'color'>,
): Graph {
  const edge = graph.edges.find((candidate) => candidate.id === edgeId)
  if (!edge) throw new Error(`Unknown edge ${edgeId}`)
  const source = graph.nodes.find((node) => node.id === edge.source)
  const target = graph.nodes.find((node) => node.id === edge.target)
  if (!source || !target)
    throw new Error(`Edge ${edgeId} references a missing node`)
  const id = uniqueId('inserted', new Set(graph.nodes.map((node) => node.id)))
  return {
    ...cloneGraph(graph),
    nodes: [
      ...graph.nodes,
      {
        ...node,
        id,
        x: (source.x + target.x) / 2,
        y: (source.y + target.y) / 2,
      },
    ],
    edges: [
      ...graph.edges.filter((candidate) => candidate.id !== edgeId),
      { ...edge, id: `${edge.id}-before`, target: id },
      { ...edge, id: `${edge.id}-after`, source: id },
    ],
  }
}

function uniqueId(prefix: string, ids: ReadonlySet<string>): string {
  let count = 1
  while (ids.has(`${prefix}-${count}`)) count += 1
  return `${prefix}-${count}`
}
