import { diagramScale } from './sharedDiagram'
import { useRef, useState, type PointerEvent } from 'react'
import { withinLasso, strokePath, touchesDrawing } from './whiteboardGeometry'
import { edgeRoute, flattenRoute, touches } from './edgeGeometry'
import {
  createNode,
  deleteElements,
  type Graph,
  type Point,
  type StrokePoint,
} from './model'
export type BoardTool = 'lasso' | 'rectangle' | 'draw' | 'erase'
interface Props {
  lassoMode?: 'partial' | 'full'
  tool: BoardTool
  graph: Graph
  viewport: Point & { zoom: number }
  onSelect: (ids: string[]) => void
  onChange: (graph: Graph) => void
}
export default function Whiteboard({
  tool,
  lassoMode = 'partial',
  graph,
  viewport,
  onSelect,
  onChange,
}: Props) {
  const [path, setPath] = useState<StrokePoint[]>([])
  const stroke = useRef<StrokePoint[]>([])
  const pointer = useRef<number | null>(null)
  const point = (
    e: PointerEvent<SVGSVGElement>,
    sample = e.nativeEvent,
  ): StrokePoint => {
    const box = e.currentTarget.getBoundingClientRect()
    const scale = diagramScale(e.currentTarget.parentElement)
    return {
      ...(tool === 'draw' && sample.pointerType === 'pen'
        ? { pressure: sample.pressure }
        : {}),
      x: ((sample.clientX - box.left) / scale - viewport.x) / viewport.zoom,
      y: ((sample.clientY - box.top) / scale - viewport.y) / viewport.zoom,
    }
  }
  const [preview, setPreview] = useState<{
    ids: Set<string>
    edges: { id: string; d: string }[]
  }>({ ids: new Set(), edges: [] })
  const clear = () => {
    pointer.current = null
    stroke.current = []
    setPath([])
    if (tool === 'erase') setPreview({ ids: new Set(), edges: [] })
  }
  function erased(points: Point[], surface: SVGSVGElement | null) {
    const tolerance = 6 / viewport.zoom
    const ids = graph.nodes
      .filter((n) => {
        if (n.freeflow?.deletable === false) return false
        if (n.stroke) {
          return touchesDrawing(
            points,
            n.stroke.map((p) => ({
              ...p,
              x: n.x + p.x * n.width,
              y: n.y + p.y * n.height,
            })),
            tolerance,
          )
        }
        const x = n.x + n.width,
          y = n.y + n.height
        return (
          points.some(
            (p) => p.x >= n.x && p.x <= x && p.y >= n.y && p.y <= y,
          ) ||
          touches(
            points,
            [
              { x: n.x, y: n.y },
              { x, y: n.y },
              { x, y },
              { x: n.x, y },
              { x: n.x, y: n.y },
            ],
            0,
          )
        )
      })
      .map((n) => n.id)
    const byId = new Map(graph.nodes.map((n) => [n.id, n]))
    const rendered = new Map(
      Array.from(
        surface?.parentElement?.querySelectorAll<SVGPathElement>(
          '.freeflow__edge .freeflow__edge-path',
        ) ?? [],
        (el) => [el.closest('[data-id]')?.getAttribute('data-id'), el],
      ),
    )
    const edges: { id: string; d: string }[] = []
    for (const edge of graph.edges) {
      const source = byId.get(edge.source),
        target = byId.get(edge.target)
      if (!source || !target || edge.freeflow?.deletable === false) continue
      const el = rendered.get(edge.id)
      let route: Point[]
      if (el && typeof el.getTotalLength === 'function') {
        const length = el.getTotalLength(),
          segments = Math.max(1, Math.ceil(length / tolerance))
        route = Array.from({ length: segments + 1 }, (_, i) =>
          el.getPointAtLength((length * i) / segments),
        )
      } else
        route = flattenRoute(
          edgeRoute(edge, source, target, graph.nodes),
          tolerance / 4,
        )
      if (touches(points, route, tolerance)) {
        ids.push(edge.id)
        if (el) edges.push({ id: edge.id, d: el.getAttribute('d')! })
      }
    }
    return { ids: new Set(ids), edges }
  }
  const finish = (e: PointerEvent<SVGSVGElement>) => {
    if (pointer.current !== e.pointerId) return
    const points = [...stroke.current, point(e)],
      first = points[0],
      last = points[points.length - 1]
    clear()
    if (tool === 'lasso') {
      const ids = graph.nodes
          .filter((n) => withinLasso(n, points, lassoMode))
          .map((n) => n.id),
        selected = new Set(ids)
      onSelect([
        ...ids,
        ...graph.edges
          .filter(
            (e) =>
              selected.has(e.source) &&
              selected.has(e.target) &&
              e.freeflow?.selectable !== false,
          )
          .map((e) => e.id),
      ])
      return
    }
    if (tool === 'erase') {
      const ids = [...erased(points, e.currentTarget).ids]
      if (ids.length) {
        onChange(deleteElements(graph, ids))
        onSelect([])
      }
      return
    }
    const vertices = tool === 'rectangle' ? [first, last] : points
    const xs = vertices.map((p) => p.x),
      ys = vertices.map((p) => p.y)
    const x = Math.min(...xs),
      y = Math.min(...ys),
      width = Math.max(2, Math.max(...xs) - x),
      height = Math.max(2, Math.max(...ys) - y)
    const drawing = tool === 'draw'
    const result = createNode(graph, {
      x,
      y,
      width,
      height,
      kind: drawing ? 'drawing' : 'rectangle',
      label: drawing ? 'Drawing' : 'Rectangle',
      color: drawing ? '#51516a' : '#aa98cc',
      ...(drawing
        ? {
            stroke: points.map((p) => ({
              ...p,
              x: (p.x - x) / width,
              y: (p.y - y) / height,
            })),
          }
        : {}),
    })
    onChange(result.graph)
    onSelect([result.node.id])
  }
  function updateStroke(surface: SVGSVGElement) {
    setPath(stroke.current)
    if (tool === 'erase') setPreview(erased(stroke.current, surface))
  }
  const first = path[0],
    last = path[path.length - 1]
  return (
    <svg
      aria-label={tool + ' surface'}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        zIndex: 12,
        touchAction: 'none',
        cursor: 'crosshair',
      }}
      onPointerDown={(e) => {
        if (pointer.current !== null || e.button !== 0) return
        e.stopPropagation()
        pointer.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        stroke.current = [point(e)]
        updateStroke(e.currentTarget)
      }}
      onPointerMove={(e) => {
        if (e.pointerId === pointer.current) {
          const samples = e.nativeEvent.getCoalescedEvents?.()
          stroke.current = stroke.current.concat(
            samples?.length
              ? samples.map((sample) => point(e, sample))
              : [point(e)],
          )
          updateStroke(e.currentTarget)
        }
      }}
      onPointerUp={finish}
      onPointerCancel={clear}
    >
      <g
        transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`}
      >
        {preview.ids.size > 0 &&
          graph.nodes
            .filter((n) => preview.ids.has(n.id))
            .map((n) => (
              <rect
                key={n.id}
                data-erase-preview={n.id}
                x={n.x}
                y={n.y}
                width={n.width}
                height={n.height}
                rx={6}
                fill="#e24f5540"
                stroke="#dc4a50"
              />
            ))}
        {preview.edges.map((edge) => (
          <path
            key={edge.id}
            data-erase-preview={edge.id}
            d={edge.d}
            fill="none"
            stroke="#dc4a50"
            strokeWidth="4"
          />
        ))}
        {tool === 'lasso' &&
          graph.nodes
            .filter((n) => withinLasso(n, path, lassoMode))
            .map((n) => (
              <rect
                key={n.id}
                x={n.x}
                y={n.y}
                width={n.width}
                height={n.height}
                rx="8"
                fill="#8060bd22"
                stroke="#8060bd"
              />
            ))}
        {first &&
          last &&
          (tool === 'rectangle' ? (
            <rect
              x={Math.min(first.x, last.x)}
              y={Math.min(first.y, last.y)}
              width={Math.abs(last.x - first.x)}
              height={Math.abs(last.y - first.y)}
              fill="#aa98cc33"
              stroke="#aa98cc"
            />
          ) : (
            <path
              d={
                tool === 'draw'
                  ? strokePath(path)
                  : 'M ' + path.map((p) => p.x + ' ' + p.y).join(' L ')
              }
              fill={
                tool === 'draw'
                  ? '#51516a'
                  : tool === 'lasso'
                    ? '#9988cc22'
                    : 'none'
              }
              stroke={
                tool === 'draw'
                  ? 'none'
                  : tool === 'erase'
                    ? '#db7868'
                    : '#51516a'
              }
              strokeWidth={tool === 'erase' ? 8 : 2}
              strokeDasharray={tool === 'lasso' ? '5 3' : undefined}
            />
          ))}
      </g>
    </svg>
  )
}
