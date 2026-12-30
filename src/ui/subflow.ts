import type { Edge, Node } from '../freeflow/types'

export interface SubflowProxyPort {
  handleId: string
  direction: 'input' | 'output'
  innerNodeId: string
  innerHandleId: string | null
  label: string
}

export interface SubflowNodeData extends Record<string, unknown> {
  label: string
  subflow: {
    nodes: Node[]
    edges: Edge[]
    proxies: SubflowProxyPort[]
  }
}

export function collapseSubflow(params: {
  nodes: readonly Node[]
  edges: readonly Edge[]
  selectedIds: ReadonlySet<string>
  subflowId: string
  label: string
}): { nodes: Node[]; edges: Edge[] } {
  const { nodes, edges, selectedIds, subflowId, label } = params
  if (selectedIds.size < 2) {
    throw new Error('Select at least two nodes to collapse into a subflow')
  }
  const innerNodes = nodes.filter((node) => selectedIds.has(node.id))
  if (innerNodes.length < 2) {
    throw new Error('Selected nodes were not found in the graph')
  }
  const outerNodes = nodes.filter((node) => !selectedIds.has(node.id))

  let minX = Infinity
  let minY = Infinity
  for (const node of innerNodes) {
    if (node.position.x < minX) minX = node.position.x
    if (node.position.y < minY) minY = node.position.y
  }

  const innerEdges: Edge[] = []
  const outerEdges: Edge[] = []
  const proxies: SubflowProxyPort[] = []
  const seenProxy = new Map<string, SubflowProxyPort>()

  const getProxy = (
    direction: 'input' | 'output',
    innerNodeId: string,
    innerHandleId: string | null,
  ): SubflowProxyPort => {
    const key = `${direction}:${innerNodeId}:${innerHandleId ?? ''}`
    const existing = seenProxy.get(key)
    if (existing) return existing
    const handleId = `proxy-${direction}-${proxies.length + 1}`
    const proxy: SubflowProxyPort = {
      handleId,
      direction,
      innerNodeId,
      innerHandleId,
      label: innerHandleId ? `${innerNodeId}.${innerHandleId}` : innerNodeId,
    }
    seenProxy.set(key, proxy)
    proxies.push(proxy)
    return proxy
  }

  for (const edge of edges) {
    const sourceInside = selectedIds.has(edge.source)
    const targetInside = selectedIds.has(edge.target)
    if (sourceInside && targetInside) {
      innerEdges.push(edge)
    } else if (!sourceInside && targetInside) {
      const proxy = getProxy('input', edge.target, edge.targetHandle ?? null)
      outerEdges.push({
        ...edge,
        target: subflowId,
        targetHandle: proxy.handleId,
      })
    } else if (sourceInside && !targetInside) {
      const proxy = getProxy('output', edge.source, edge.sourceHandle ?? null)
      outerEdges.push({
        ...edge,
        source: subflowId,
        sourceHandle: proxy.handleId,
      })
    } else {
      outerEdges.push(edge)
    }
  }

  const subflowNode: Node<SubflowNodeData> = {
    id: subflowId,
    type: 'subflow',
    position: { x: minX, y: minY },
    data: {
      label,
      subflow: {
        nodes: innerNodes.map((node) => ({
          ...node,
          position: {
            x: node.position.x - minX,
            y: node.position.y - minY,
          },
        })),
        edges: innerEdges,
        proxies,
      },
    },
  }

  return {
    nodes: [...outerNodes, subflowNode],
    edges: outerEdges,
  }
}

export function expandSubflow(params: {
  nodes: readonly Node[]
  edges: readonly Edge[]
  subflowId: string
}): { nodes: Node[]; edges: Edge[] } {
  const { nodes, edges, subflowId } = params
  const target = nodes.find((node) => node.id === subflowId)
  if (!target) throw new Error(`Subflow node "${subflowId}" not found`)
  const subflow = (target.data as Partial<SubflowNodeData>).subflow
  if (!subflow) {
    throw new Error(`Node "${subflowId}" does not contain a subflow`)
  }

  const proxyByHandle = new Map(
    subflow.proxies.map((proxy) => [proxy.handleId, proxy]),
  )
  const restoredNodes = subflow.nodes.map((node) => ({
    ...node,
    position: {
      x: node.position.x + target.position.x,
      y: node.position.y + target.position.y,
    },
  }))

  const rewiredEdges = edges.map((edge) => {
    if (edge.target === subflowId && edge.targetHandle) {
      const proxy = proxyByHandle.get(edge.targetHandle)
      if (proxy) {
        return {
          ...edge,
          target: proxy.innerNodeId,
          targetHandle: proxy.innerHandleId ?? undefined,
        }
      }
    }
    if (edge.source === subflowId && edge.sourceHandle) {
      const proxy = proxyByHandle.get(edge.sourceHandle)
      if (proxy) {
        return {
          ...edge,
          source: proxy.innerNodeId,
          sourceHandle: proxy.innerHandleId ?? undefined,
        }
      }
    }
    return edge
  })

  return {
    nodes: [...nodes.filter((node) => node.id !== subflowId), ...restoredNodes],
    edges: [...rewiredEdges, ...subflow.edges],
  }
}
