import { ConnectorButton } from '../freeflow/canvas/ConnectorButton'
import { EdgeText } from '../freeflow/EdgeText'
import { anchors } from './nodeHandles'
import type { CSSProperties, ComponentProps, ReactNode } from 'react'
import type Canvas from '../freeflow/canvas/Canvas'
import type { CanvasEdgeGeometry } from '../freeflow/canvas/Canvas'
import type { FlowNode, FlowEdge, Graph } from '../freeflow/canvas/model'
import { EdgeMarkerDefinition } from '../freeflow/edgeMarkers'
import type { Edge } from '../freeflow/types'
type CanvasProps = ComponentProps<typeof Canvas>
type Connection = Parameters<NonNullable<CanvasProps['onHandleConnect']>>[0]
export function importedCanvas(graph: Graph, onChange: (graph: Graph) => void) {
  const raw = graph.nodes.filter((n) => !!n.freeflow)
  const nodes = new Map(graph.nodes.map((n) => [n.id, n])),
    edges = new Map(graph.edges.map((e) => [e.id, e]))
  const groups = new Map(raw.map((n) => [n.id, anchors(n)]))
  const connect = (c: Connection) => {
    if (
      graph.edges.some(
        (e) =>
          e.source === c.source &&
          e.target === c.target &&
          (e.freeflow?.sourceHandle ?? null) === c.sourceHandle &&
          (e.freeflow?.targetHandle ?? null) === c.targetHandle,
      )
    )
      return
    const id = crypto.randomUUID()
    onChange({
      ...graph,
      edges: [
        ...graph.edges,
        {
          id,
          source: c.source,
          target: c.target,
          label: '',
          type: 'bezier',
          freeflow: { ...c, id },
        },
      ],
    })
  }
  const reconnect = (id: string, c: Connection) =>
    onChange({
      ...graph,
      edges: graph.edges.map((e) =>
        e.id === id
          ? {
              ...e,
              source: c.source,
              target: c.target,
              freeflow: { ...e.freeflow, ...c, id },
            }
          : e,
      ),
    })
  const options: Partial<CanvasProps> = raw.length
    ? {
        handles: Array.from(groups.values()).flat(),
        customHandleNodeIds: raw.map((n) => n.id),
        edgeHandles: Object.fromEntries(
          graph.edges.map((e) => [
            e.id,
            {
              sourceHandle:
                typeof e.freeflow?.sourceHandle === 'string'
                  ? e.freeflow.sourceHandle
                  : null,
              targetHandle:
                typeof e.freeflow?.targetHandle === 'string'
                  ? e.freeflow.targetHandle
                  : null,
            },
          ]),
        ),
        onHandleConnect: connect,
        onHandleReconnect: reconnect,
        isNodeDraggable: (id) => nodes.get(id)?.freeflow?.draggable !== false,
        isNodeDeletable: (id) => nodes.get(id)?.freeflow?.deletable !== false,
        isNodeSelectable: (id) => nodes.get(id)?.freeflow?.selectable !== false,
        isNodeConnectable: (id) =>
          nodes.get(id)?.freeflow?.connectable !== false,
        isEdgeDeletable: (id) => edges.get(id)?.freeflow?.deletable !== false,
        isEdgeSelectable: (id) => edges.get(id)?.freeflow?.selectable !== false,
        getNodeExtent: (id) => {
          const n = nodes.get(id),
            extent = n?.freeflow?.extent
          if (extent === 'parent' && n?.parentId) {
            const p = nodes.get(n.parentId)
            if (p)
              return [
                [p.x, p.y],
                [p.x + p.width, p.y + p.height],
              ]
          }
          if (
            Array.isArray(extent) &&
            extent.length === 2 &&
            extent.every(
              (v) =>
                Array.isArray(v) && v.length === 2 && v.every(Number.isFinite),
            )
          )
            return extent as [[number, number], [number, number]]
          return undefined
        },
      }
    : {}
  function renderNode(n: FlowNode, content?: ReactNode) {
    if (!n.freeflow) return undefined
    return (
      <>
        <span
          className="imported-label"
          style={n.freeflow.style as CSSProperties}
        >
          {content ?? n.label}
        </span>
        {groups.get(n.id)?.map((h) => (
          <ConnectorButton
            key={h.type + '-' + h.id}
            type="button"
            disabled={n.freeflow?.connectable === false}
            aria-label={h.type + ' ' + (h.id ?? 'handle') + ' on ' + n.label}
            className="flow-handle"
            data-flow-handle=""
            data-node-id={n.id}
            data-handle-id={h.id ?? ''}
            data-handle-type={h.type}
            data-handle-position={h.position}
            style={{
              left: h.x - n.x,
              top: h.y - n.y,
              transform: 'translate(-50%,-50%)',
            }}
          />
        ))}
      </>
    )
  }
  function renderEdge(e: FlowEdge, g: CanvasEdgeGeometry) {
    if (!e.freeflow) return undefined
    const first = e.freeflow.markerStart as Edge['markerEnd'],
      last = e.freeflow.markerEnd as Edge['markerEnd']
    const key = g.markerId + '-' + encodeURIComponent(e.id)
    const url = (m: Edge['markerEnd'], id: string) =>
      typeof m === 'string'
        ? 'url(#' + m + ')'
        : m
          ? 'url(#' + id + ')'
          : undefined
    return (
      <>
        <defs>
          <EdgeMarkerDefinition id={key + 's'} marker={first} />
          <EdgeMarkerDefinition id={key + 't'} marker={last} />
        </defs>
        <path
          className={
            'flow-edge freeflow__edge-path' +
            (e.freeflow.animated ? ' freeflow__edge-path--animated' : '')
          }
          d={g.path}
          markerStart={url(first, key + 's')}
          markerEnd={url(last, key + 't')}
          style={e.freeflow.style as CSSProperties}
        />
        {e.label && <EdgeText x={g.labelX} y={g.labelY} label={e.label} />}
      </>
    )
  }
  return { options, renderNode, renderEdge }
}
