import type { FlowStore } from './store'
import type { Edge, Node } from './types'

export async function deleteFlowElements<
  N extends Node = Node,
  E extends Edge = Edge,
>(
  store: FlowStore,
  input: {
    nodes?: { id: string }[]
    edges?: { id: string }[]
  },
): Promise<{ deletedNodes: N[]; deletedEdges: E[] }> {
  const currentNodes = store.getState().nodes as N[]
  const currentEdges = store.getState().edges as E[]
  const requested = new Set(input.nodes?.map((n) => n.id))
  const eids = new Set(input.edges?.map((e) => e.id))
  const ids = new Set(
    currentNodes
      .filter((n) => requested.has(n.id) && n.deletable !== false)
      .map((n) => n.id),
  )
  let count = -1
  while (count !== ids.size) {
    count = ids.size
    for (const n of currentNodes) {
      if (n.parentId && ids.has(n.parentId) && n.deletable !== false) {
        ids.add(n.id)
      }
    }
  }
  let deletedNodes = currentNodes.filter((n) => ids.has(n.id))
  const removed = new Set(deletedNodes.map((n) => n.id))
  let deletedEdges = currentEdges.filter(
    (e) =>
      removed.has(e.source) ||
      removed.has(e.target) ||
      (eids.has(e.id) && e.deletable !== false),
  )
  if (deletedNodes.length === 0 && deletedEdges.length === 0) {
    return { deletedNodes: [], deletedEdges: [] }
  }
  const applyDeletion = (finalNodes: N[], finalEdges: E[]) => {
    if (finalNodes.length === 0 && finalEdges.length === 0) {
      return { deletedNodes: [] as N[], deletedEdges: [] as E[] }
    }
    if (finalNodes.length > 0) {
      store.commitNodeChanges(
        finalNodes.map((n) => ({ type: 'remove', id: n.id })),
      )
    }
    if (finalEdges.length > 0) {
      store.commitEdgeChanges(
        finalEdges.map((e) => ({ type: 'remove', id: e.id })),
      )
    }
    store.deleteHooks?.after({ nodes: finalNodes, edges: finalEdges })
    return { deletedNodes: finalNodes, deletedEdges: finalEdges }
  }
  if (!store.deleteHooks?.before) {
    return applyDeletion(deletedNodes, deletedEdges)
  }
  const result = await store.deleteHooks.before({
    nodes: deletedNodes,
    edges: deletedEdges,
  })
  if (result === false) {
    return { deletedNodes: [], deletedEdges: [] }
  }
  if (result !== true) {
    const allowed = new Set(result.nodes.map((n) => n.id))
    const allowedEdges = new Set(result.edges.map((e) => e.id))
    deletedNodes = currentNodes.filter((n) => allowed.has(n.id))
    deletedEdges = currentEdges.filter(
      (e) =>
        allowedEdges.has(e.id) ||
        allowed.has(e.source) ||
        allowed.has(e.target),
    )
  }
  return applyDeletion(deletedNodes, deletedEdges)
}
