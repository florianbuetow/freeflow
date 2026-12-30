import {
  getVisibleGraph,
  deleteElements,
  type Graph,
} from '../freeflow/canvas/model'
/** A node shared by two branches stays visible while either branch is open. */
export function branchView(graph: Graph, collapsed: Set<string>): Graph {
  if (!collapsed.size) {
    const hidden = new Set(
      graph.nodes.filter((n) => n.freeflow?.hidden === true).map((n) => n.id),
    )
    if (!hidden.size && !graph.edges.some((e) => e.freeflow?.hidden === true))
      return graph
    return {
      nodes: graph.nodes.filter((n) => !hidden.has(n.id)),
      edges: graph.edges.filter(
        (e) =>
          !hidden.has(e.source) &&
          !hidden.has(e.target) &&
          e.freeflow?.hidden !== true,
      ),
    }
  }
  const outgoing = new Map<string, string[]>(),
    incoming = new Set<string>()
  for (const edge of graph.edges) {
    outgoing.set(edge.source, [
      ...(outgoing.get(edge.source) ?? []),
      edge.target,
    ])
    incoming.add(edge.target)
  }
  function reachable(starts: string[], stop: Set<string>) {
    const found = new Set<string>(),
      queue = [...starts]
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i]
      if (found.has(id)) continue
      found.add(id)
      if (!stop.has(id)) queue.push(...(outgoing.get(id) ?? []))
    }
    return found
  }
  const roots = graph.nodes.filter((n) => !incoming.has(n.id)).map((n) => n.id)
  const all = reachable(roots, new Set())
  for (const n of graph.nodes) {
    if (!all.has(n.id)) {
      roots.push(n.id)
      for (const id of reachable([n.id], new Set())) all.add(id)
    }
  }
  const shown = reachable(roots, collapsed)
  const nodes = getVisibleGraph(graph, collapsed).nodes.filter(
    (n) => shown.has(n.id) && n.freeflow?.hidden !== true,
  )
  const ids = new Set(nodes.map((n) => n.id))
  return {
    nodes,
    edges: graph.edges.filter(
      (e) =>
        ids.has(e.source) &&
        ids.has(e.target) &&
        !collapsed.has(e.source) &&
        e.freeflow?.hidden !== true,
    ),
  }
}
export function mergeBranchEdit(
  graph: Graph,
  visible: Graph,
  edited: Graph,
): Graph {
  if (graph === visible) return edited
  const nodeIds = new Set(visible.nodes.map((n) => n.id)),
    edgeIds = new Set(visible.edges.map((e) => e.id))
  const removed = visible.nodes
    .filter((n) => !edited.nodes.some((item) => item.id === n.id))
    .map((n) => n.id)
  const retained = deleteElements(graph, removed)
  const nodes = [
    ...retained.nodes.filter((n) => !nodeIds.has(n.id)),
    ...edited.nodes,
  ]
  const ids = new Set(nodes.map((n) => n.id))
  return {
    nodes,
    edges: [
      ...graph.edges.filter(
        (e) => !edgeIds.has(e.id) && ids.has(e.source) && ids.has(e.target),
      ),
      ...edited.edges,
    ],
  }
}
