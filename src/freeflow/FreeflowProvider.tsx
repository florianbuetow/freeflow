import { useState, type ReactNode } from 'react'
import { lookupNodes, boundsNode } from './lookup'
import { createFlowStore, FlowContext } from './store'
import { getNodesBounds, getViewportForBounds } from './utils'
import type { Node, Edge, NodeOrigin, CoordinateExtent } from './types'
import type { FitViewOptions } from './instance'
export interface FreeflowProviderProps {
  children: ReactNode
  initialNodes?: Node[]
  initialEdges?: Edge[]
  defaultNodes?: Node[]
  defaultEdges?: Edge[]
  initialWidth?: number
  initialHeight?: number
  initialMinZoom?: number
  initialMaxZoom?: number
  initialFitViewOptions?: FitViewOptions
  fitView?: boolean
  nodeOrigin?: NodeOrigin
  nodeExtent?: CoordinateExtent
  zIndexMode?: 'auto' | 'basic' | 'manual'
}
export default function FreeflowProvider(props: FreeflowProviderProps) {
  const [store] = useState(() => {
    const nodes = props.initialNodes ?? props.defaultNodes ?? [],
      edges = props.initialEdges ?? props.defaultEdges ?? []
    const width = props.initialWidth ?? 0,
      height = props.initialHeight ?? 0,
      minZoom = props.initialMinZoom ?? 0.5,
      maxZoom = props.initialMaxZoom ?? 2
    const opts = props.initialFitViewOptions,
      ids = opts?.nodes && new Set(opts.nodes.map((n) => n.id))
    const bounds = getNodesBounds(
      Array.from(lookupNodes(nodes, props.nodeOrigin).nodeLookup.values())
        .filter(
          (n) =>
            (opts?.includeHiddenNodes || !n.hidden) && (!ids || ids.has(n.id)),
        )
        .map(boundsNode),
    )
    const viewport =
      props.fitView && width && height
        ? getViewportForBounds(
            bounds,
            width,
            height,
            opts?.minZoom ?? minZoom,
            opts?.maxZoom ?? maxZoom,
            opts?.padding ?? '5%',
          )
        : { x: 0, y: 0, zoom: 1 }
    return createFlowStore({
      nodes,
      edges,
      viewport,
      width,
      height,
      minZoom,
      maxZoom,
      nodeOrigin: props.nodeOrigin,
      nodeExtent: props.nodeExtent,
      zIndexMode: props.zIndexMode,
    })
  })
  return (
    <FlowContext.Provider value={store}>{props.children}</FlowContext.Provider>
  )
}
