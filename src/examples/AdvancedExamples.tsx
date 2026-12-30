import { diagramScale } from '../freeflow/canvas/sharedDiagram'
import { svgPoint } from './svgCoordinates'
import { useMemo, useRef, useState } from 'react'
import Canvas from '../freeflow/canvas/Canvas'
import type { FlowNode, Graph, Point } from '../freeflow/canvas/model'

type Box = {
  id: string
  label: string
  x: number
  y: number
  width: number
  height: number
}
type Drag = { id: string; dx: number; dy: number }

function boundaryPoint(from: Box, to: Box): Point {
  const center = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
  const target = { x: to.x + to.width / 2, y: to.y + to.height / 2 }
  const dx = target.x - center.x
  const dy = target.y - center.y
  const scale =
    1 /
    Math.max(
      Math.abs(dx) / (from.width / 2),
      Math.abs(dy) / (from.height / 2),
      0.001,
    )
  return { x: center.x + dx * scale, y: center.y + dy * scale }
}

function overlaps(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  )
}

export function FloatingIntersectionsExample() {
  const [boxes, setBoxes] = useState<Box[]>([
    {
      id: 'source',
      label: 'Floating source',
      x: 80,
      y: 170,
      width: 170,
      height: 100,
    },
    {
      id: 'target',
      label: 'Floating target',
      x: 650,
      y: 170,
      width: 170,
      height: 100,
    },
    {
      id: 'blocker',
      label: 'Intersection detector',
      x: 360,
      y: 40,
      width: 180,
      height: 90,
    },
  ])
  const drag = useRef<Drag | null>(null)
  const splitOnDrop = useRef(false)
  const [split, setSplit] = useState(false)
  const source = boxes[0]
  const target = boxes[1]
  const blocker = boxes[2]
  const start = boundaryPoint(source, target)
  const end = boundaryPoint(target, source)
  const intersection = segmentHitsBox(start, end, blocker)
  return (
    <div className="pointer-demo">
      <div className="pointer-note">
        Drag any node. Edge endpoints float around node boundaries and the path
        reports intersections.
      </div>
      <svg
        viewBox="0 0 900 500"
        aria-label="Floating edge canvas"
        onPointerMove={(event) => {
          if (!drag.current) return
          const point = svgPoint(event)
          setBoxes((current) => {
            const next = current.map((box) =>
              box.id === drag.current?.id
                ? {
                    ...box,
                    x: point.x - drag.current.dx,
                    y: point.y - drag.current.dy,
                  }
                : box,
            )
            if (drag.current?.id === 'blocker') {
              splitOnDrop.current = segmentHitsBox(
                boundaryPoint(next[0], next[1]),
                boundaryPoint(next[1], next[0]),
                next[2],
              )
            }
            return next
          })
        }}
        onPointerUp={() => {
          if (drag.current?.id === 'blocker' && splitOnDrop.current) {
            setSplit(true)
          }
          drag.current = null
          splitOnDrop.current = false
        }}
      >
        {split ? (
          <>
            <path
              className="advanced-edge hit"
              d={`M ${start.x} ${start.y} L ${blocker.x} ${blocker.y + blocker.height / 2}`}
            />
            <path
              className="advanced-edge hit"
              d={`M ${blocker.x + blocker.width} ${blocker.y + blocker.height / 2} L ${end.x} ${end.y}`}
            />
          </>
        ) : (
          <path
            className={intersection ? 'advanced-edge hit' : 'advanced-edge'}
            d={`M ${start.x} ${start.y} L ${end.x} ${end.y}`}
          />
        )}
        <text
          className="edge-caption"
          x={(start.x + end.x) / 2}
          y={(start.y + end.y) / 2 - 12}
        >
          {split
            ? 'edge split by dropped node'
            : intersection
              ? 'intersects node'
              : 'clear path'}
        </text>
        {boxes.map((box, index) => (
          <g
            key={box.id}
            className={
              intersection && index === 2
                ? 'advanced-node intersecting'
                : overlaps(source, target) && index < 2
                  ? 'advanced-node intersecting'
                  : 'advanced-node'
            }
            transform={`translate(${box.x} ${box.y})`}
            onPointerDown={(event) => {
              const point = svgPoint(event)
              drag.current = {
                id: box.id,
                dx: point.x - box.x,
                dy: point.y - box.y,
              }
              event.currentTarget.setPointerCapture?.(event.pointerId)
            }}
          >
            <rect width={box.width} height={box.height} rx="16" />
            <text x={box.width / 2} y={box.height / 2 + 5}>
              {box.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function segmentHitsBox(start: Point, end: Point, box: Box): boolean {
  for (let step = 0; step <= 40; step += 1) {
    const ratio = step / 40
    const x = start.x + (end.x - start.x) * ratio
    const y = start.y + (end.y - start.y) * ratio
    if (
      x >= box.x &&
      x <= box.x + box.width &&
      y >= box.y &&
      y <= box.y + box.height
    )
      return true
  }
  return false
}

export function RotatableNodeExample() {
  const [box, setBox] = useState({ x: 340, y: 180, angle: -8 })
  const action = useRef<'move' | 'rotate' | null>(null)
  const offset = useRef<Point>({ x: 0, y: 0 })
  return (
    <div className="pointer-demo">
      <div className="pointer-note">
        Drag the card body to move it. Drag the round handle to rotate it.
      </div>
      <svg
        viewBox="0 0 900 500"
        aria-label="Rotatable node canvas"
        onPointerMove={(event) => {
          if (!action.current) return
          const point = svgPoint(event)
          if (action.current === 'move')
            setBox((current) => ({
              ...current,
              x: point.x - offset.current.x,
              y: point.y - offset.current.y,
            }))
          else
            setBox((current) => ({
              ...current,
              angle: Math.round(
                (Math.atan2(
                  point.y - (current.y + 70),
                  point.x - (current.x + 110),
                ) *
                  180) /
                  Math.PI +
                  90,
              ),
            }))
        }}
        onPointerUp={() => {
          action.current = null
        }}
      >
        <g
          className="rotatable-node"
          transform={`translate(${box.x} ${box.y}) rotate(${box.angle} 110 70)`}
        >
          <line x1="110" y1="0" x2="110" y2="-42" />
          <circle
            className="rotate-handle"
            cx="110"
            cy="-48"
            r="13"
            onPointerDown={(event) => {
              action.current = 'rotate'
              event.currentTarget.setPointerCapture?.(event.pointerId)
            }}
          />
          <rect
            width="220"
            height="140"
            rx="18"
            onPointerDown={(event) => {
              const point = svgPoint(event)
              offset.current = { x: point.x - box.x, y: point.y - box.y }
              action.current = 'move'
              event.currentTarget.setPointerCapture?.(event.pointerId)
            }}
          />
          <text x="110" y="64">
            Rotatable node
          </text>
          <text className="sub" x="110" y="88">
            {box.angle}°
          </text>
        </g>
      </svg>
    </div>
  )
}

export function MultiConnectionExample() {
  const sources = [
    { id: 'one', x: 130, y: 100 },
    { id: 'two', x: 130, y: 250 },
    { id: 'three', x: 130, y: 400 },
  ]
  const target = { x: 735, y: 250 }
  const [active, setActive] = useState(['one', 'two'])
  const [pointer, setPointer] = useState<Point | null>(null)
  const [marquee, setMarquee] = useState<{
    start: Point
    current: Point
  } | null>(null)
  const [connected, setConnected] = useState<string[]>([])
  const selectInBox = (start: Point, current: Point) => {
    const left = Math.min(start.x, current.x)
    const right = Math.max(start.x, current.x)
    const top = Math.min(start.y, current.y)
    const bottom = Math.max(start.y, current.y)
    const hits = sources
      .filter(
        (source) =>
          source.x + 75 >= left &&
          source.x - 75 <= right &&
          source.y + 30 >= top &&
          source.y - 30 <= bottom,
      )
      .map((source) => source.id)
    setActive(hits)
  }
  return (
    <div className="pointer-demo">
      <div className="pointer-note">
        Drag a selection box or click source nodes, then drag from any purple
        handle to the collector.
      </div>
      <svg
        viewBox="0 0 900 500"
        aria-label="Multi connection canvas"
        onPointerDown={(event) => {
          if (event.button !== 0 || pointer) return
          if ((event.target as Element).closest('.source-chip, .collector'))
            return
          const start = svgPoint(event)
          setMarquee({ start, current: start })
          event.currentTarget.setPointerCapture?.(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (pointer) {
            setPointer(svgPoint(event))
            return
          }
          if (marquee) {
            const current = svgPoint(event)
            setMarquee({ start: marquee.start, current })
            selectInBox(marquee.start, current)
          }
        }}
        onPointerUp={(event) => {
          if (pointer) {
            const point = svgPoint(event)
            if (Math.hypot(point.x - target.x, point.y - target.y) < 85)
              setConnected(active)
            setPointer(null)
            return
          }
          if (marquee) {
            const current = svgPoint(event)
            if (
              Math.hypot(
                current.x - marquee.start.x,
                current.y - marquee.start.y,
              ) > 4
            ) {
              selectInBox(marquee.start, current)
            }
            setMarquee(null)
          }
        }}
      >
        {connected.map((id) => {
          const source = sources.find((item) => item.id === id)
          return source ? (
            <path
              key={id}
              className="advanced-edge connected"
              d={`M ${source.x} ${source.y} C 420 ${source.y}, 480 ${target.y}, ${target.x} ${target.y}`}
            />
          ) : null
        })}
        {pointer &&
          active.map((id) => {
            const source = sources.find((item) => item.id === id)
            return source ? (
              <path
                key={id}
                className="advanced-edge preview"
                d={`M ${source.x} ${source.y} L ${pointer.x} ${pointer.y}`}
              />
            ) : null
          })}
        {marquee && (
          <rect
            className="marquee-box"
            x={Math.min(marquee.start.x, marquee.current.x)}
            y={Math.min(marquee.start.y, marquee.current.y)}
            width={Math.abs(marquee.current.x - marquee.start.x)}
            height={Math.abs(marquee.current.y - marquee.start.y)}
            fill="rgba(99, 102, 241, 0.12)"
            stroke="#6366f1"
            strokeDasharray="4 3"
          />
        )}
        {sources.map((source) => (
          <g
            key={source.id}
            className={
              active.includes(source.id) ? 'source-chip active' : 'source-chip'
            }
            transform={`translate(${source.x - 75} ${source.y - 30})`}
            onClick={() =>
              setActive((current) =>
                current.includes(source.id)
                  ? current.filter((id) => id !== source.id)
                  : [...current, source.id],
              )
            }
          >
            <rect width="150" height="60" rx="14" />
            <text x="70" y="36">
              Source {source.id}
            </text>
            <circle
              className="ff-connector"
              data-connected={connected.includes(source.id)}
              cx="150"
              cy="30"
              r="4"
              onPointerDown={(event) => {
                setPointer({ x: source.x, y: source.y })
                event.currentTarget.setPointerCapture?.(event.pointerId)
                event.stopPropagation()
              }}
            />
          </g>
        ))}
        <g
          className="collector"
          transform={`translate(${target.x - 70} ${target.y - 55})`}
        >
          <rect width="140" height="110" rx="18" />
          <text x="70" y="61">
            Collector
          </text>
        </g>
      </svg>
    </div>
  )
}

export function StressTestExample() {
  const [count, setCount] = useState(300)
  const points = useMemo(
    () =>
      Array.from({ length: count }, (_, index) => ({
        x: 30 + (index % 30) * 28,
        y: 45 + Math.floor(index / 30) * 35,
      })),
    [count],
  )
  return (
    <div className="stress-demo">
      <label className="pointer-note">
        Rendered nodes{' '}
        <input
          aria-label="Rendered nodes"
          type="range"
          min="100"
          max="900"
          step="100"
          value={count}
          onChange={(event) => setCount(Number(event.target.value))}
        />
        <strong>{count}</strong>
      </label>
      <svg viewBox="0 0 900 500" aria-label="Stress test graph">
        {points.slice(1).map((point, index) => (
          <line
            key={`e-${index}`}
            x1={points[index].x}
            y1={points[index].y}
            x2={point.x}
            y2={point.y}
          />
        ))}
        {points.map((point, index) => (
          <circle key={index} cx={point.x} cy={point.y} r="5" />
        ))}
      </svg>
    </div>
  )
}

export function TemporaryEdgesExample() {
  const [pointer, setPointer] = useState<(Point & { ghostId?: number }) | null>(
    null,
  )
  const [ghosts, setGhosts] = useState<
    Array<Point & { id: number; permanent: boolean }>
  >([])
  return (
    <div className="pointer-demo">
      <div className="pointer-note">
        Drag from the source and release on empty space. Click a ghost endpoint
        to make it permanent.
      </div>
      <svg
        viewBox="0 0 900 500"
        aria-label="Temporary edge canvas"
        onPointerMove={(event) => {
          if (pointer)
            setPointer({ ...svgPoint(event), ghostId: pointer.ghostId })
        }}
        onPointerUp={(event) => {
          if (!pointer) return
          const point = svgPoint(event)
          if (pointer.ghostId !== undefined) {
            setGhosts((current) =>
              current.map((item) =>
                item.id === pointer.ghostId
                  ? {
                      ...item,
                      ...point,
                      permanent: Math.hypot(point.x - 760, point.y - 250) < 70,
                    }
                  : item,
              ),
            )
          } else {
            setGhosts((current) => [
              ...current,
              { ...point, id: current.length + 1, permanent: false },
            ])
          }
          setPointer(null)
        }}
      >
        {ghosts.map((ghost) => (
          <g key={ghost.id}>
            <path
              className={
                ghost.permanent
                  ? 'advanced-edge connected'
                  : 'advanced-edge temporary'
              }
              d={`M 170 250 C 380 250 430 ${ghost.y} ${ghost.x} ${ghost.y}`}
            />
            <circle
              className={
                ghost.permanent
                  ? 'ff-connector ghost permanent'
                  : 'ff-connector ghost'
              }
              data-connected={ghost.permanent}
              cx={ghost.x}
              cy={ghost.y}
              r="4"
              onPointerDown={(event) => {
                setPointer({ x: ghost.x, y: ghost.y, ghostId: ghost.id })
                event.currentTarget.setPointerCapture?.(event.pointerId)
              }}
            />
            <text className="edge-caption" x={ghost.x} y={ghost.y - 24}>
              {ghost.permanent ? 'saved' : 'temporary'}
            </text>
          </g>
        ))}
        {pointer && (
          <path
            className="advanced-edge preview"
            d={`M 170 250 L ${pointer.x} ${pointer.y}`}
          />
        )}
        <g className="collector" transform="translate(40 195)">
          <rect width="130" height="110" rx="18" />
          <text x="65" y="61">
            Source
          </text>
          <circle
            className="ff-connector"
            data-connected={ghosts.length > 0}
            cx="130"
            cy="55"
            r="4"
            onPointerDown={(event) => {
              setPointer({ x: 170, y: 250 })
              event.currentTarget.setPointerCapture?.(event.pointerId)
            }}
          />
        </g>
        <g className="collector" transform="translate(695 195)">
          <rect width="130" height="110" rx="18" />
          <text x="65" y="61">
            Target
          </text>
        </g>
      </svg>
    </div>
  )
}

type EdgeState = {
  id: string
  source: number
  target: number
  marker: 'arrow' | 'dot' | 'diamond'
  label: string
}

export function EdgeWorkbenchExample() {
  const nodes = [
    { x: 120, y: 120, label: 'Input' },
    { x: 450, y: 250, label: 'Transform' },
    { x: 770, y: 120, label: 'Output' },
  ]
  const [edges, setEdges] = useState<EdgeState[]>([
    { id: 'a', source: 0, target: 1, marker: 'arrow', label: 'payload' },
    { id: 'b', source: 1, target: 2, marker: 'diamond', label: 'result' },
  ])
  const [selected, setSelected] = useState('a')
  const [dragging, setDragging] = useState<string | null>(null)
  return (
    <div className="edge-workbench">
      <div className="pointer-note">
        Click an edge for its toolbar. Drag its end marker into empty space to
        delete it.
      </div>
      <svg
        viewBox="0 0 900 500"
        aria-label="Edge toolbar canvas"
        onPointerUp={(event) => {
          if (!dragging) return
          const point = svgPoint(event)
          const onNode = nodes.some(
            (item) => Math.hypot(item.x - point.x, item.y - point.y) < 70,
          )
          if (!onNode)
            setEdges((current) =>
              current.filter((item) => item.id !== dragging),
            )
          setDragging(null)
        }}
      >
        <defs>
          <marker
            id="marker-arrow"
            markerUnits="userSpaceOnUse"
            markerWidth="10"
            markerHeight="10"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            orient="auto"
          >
            <path d="M1,1.5 L9,5 L1,8.5 z" />
          </marker>
          <marker
            id="marker-dot"
            markerWidth="8"
            markerHeight="8"
            refX="4"
            refY="4"
          >
            <circle cx="4" cy="4" r="3" />
          </marker>
          <marker
            id="marker-diamond"
            markerWidth="10"
            markerHeight="10"
            refX="5"
            refY="5"
            orient="auto"
          >
            <path d="M1,5 L5,1 L9,5 L5,9 z" />
          </marker>
        </defs>
        {edges.map((item) => {
          const source = nodes[item.source]
          const target = nodes[item.target]
          const sourceBox = {
            id: String(item.source),
            label: source.label,
            x: source.x - 65,
            y: source.y - 35,
            width: 130,
            height: 70,
          }
          const targetBox = {
            id: String(item.target),
            label: target.label,
            x: target.x - 65,
            y: target.y - 35,
            width: 130,
            height: 70,
          }
          const start = boundaryPoint(sourceBox, targetBox)
          const end = boundaryPoint(targetBox, sourceBox)
          const middle = {
            x: (start.x + end.x) / 2,
            y: (start.y + end.y) / 2,
          }
          return (
            <g
              key={item.id}
              className={
                selected === item.id ? 'work-edge selected' : 'work-edge'
              }
              onClick={() => setSelected(item.id)}
            >
              <path
                d={`M ${start.x} ${start.y} C ${middle.x} ${start.y}, ${middle.x} ${end.y}, ${end.x} ${end.y}`}
                markerEnd={`url(#marker-${item.marker})`}
              />
              <text x={middle.x} y={middle.y - 10}>
                {item.label}
              </text>
              <circle
                className="ff-connector"
                data-connected="true"
                cx={end.x}
                cy={end.y}
                r="4"
                onPointerDown={(event) => {
                  setDragging(item.id)
                  event.currentTarget.setPointerCapture?.(event.pointerId)
                }}
              />
            </g>
          )
        })}
        {nodes.map((item) => (
          <g
            key={item.label}
            className="advanced-node"
            transform={`translate(${item.x - 65} ${item.y - 35})`}
          >
            <rect width="130" height="70" rx="14" />
            <text x="65" y="41">
              {item.label}
            </text>
          </g>
        ))}
      </svg>
      {edges.some((item) => item.id === selected) && (
        <div className="edge-toolbar">
          <input
            aria-label="Edge label"
            value={edges.find((item) => item.id === selected)?.label ?? ''}
            onChange={(event) =>
              setEdges((current) =>
                current.map((item) =>
                  item.id === selected
                    ? { ...item, label: event.target.value }
                    : item,
                ),
              )
            }
          />
          <select
            aria-label="Edge marker"
            value={edges.find((item) => item.id === selected)?.marker}
            onChange={(event) =>
              setEdges((current) =>
                current.map((item) =>
                  item.id === selected
                    ? {
                        ...item,
                        marker: event.target.value as EdgeState['marker'],
                      }
                    : item,
                ),
              )
            }
          >
            <option value="arrow">Arrow</option>
            <option value="dot">Dot</option>
            <option value="diamond">Diamond</option>
          </select>
          <button
            type="button"
            onClick={() =>
              setEdges((current) =>
                current.map((item) =>
                  item.id === selected
                    ? { ...item, source: item.target, target: item.source }
                    : item,
                ),
              )
            }
          >
            Reverse
          </button>
          <button
            type="button"
            onClick={() =>
              setEdges((current) =>
                current.filter((item) => item.id !== selected),
              )
            }
          >
            Delete
          </button>
        </div>
      )}
    </div>
  )
}

export function DragHandleExample() {
  const [position, setPosition] = useState({ x: 140, y: 40 })
  const drag = useRef<Point | null>(null)
  return (
    <div
      className="drag-handle-demo"
      onPointerMove={(event) => {
        if (!drag.current) return
        const bounds = event.currentTarget.getBoundingClientRect()
        const scale = diagramScale(event.currentTarget)
        setPosition({
          x: (event.clientX - bounds.left) / scale - drag.current.x,
          y: (event.clientY - bounds.top) / scale - drag.current.y,
        })
      }}
      onPointerUp={() => {
        drag.current = null
      }}
    >
      <article style={{ left: position.x, top: position.y }}>
        <header
          onPointerDown={(event) => {
            const bounds =
              event.currentTarget.parentElement?.getBoundingClientRect()
            if (!bounds) return
            const scale = diagramScale(event.currentTarget.parentElement)
            drag.current = {
              x: (event.clientX - bounds.left) / scale,
              y: (event.clientY - bounds.top) / scale,
            }
            event.currentTarget.setPointerCapture?.(event.pointerId)
          }}
        >
          ⋮⋮ Drag from this header
        </header>
        <label>
          Node title
          <input
            aria-label="Draggable node title"
            defaultValue="Editable content"
          />
        </label>
        <textarea
          aria-label="Draggable node notes"
          defaultValue="Selecting this text does not move the node."
        />
      </article>
    </div>
  )
}

export function CollisionExample() {
  const [boxes, setBoxes] = useState<Box[]>([
    { id: 'a', label: 'Drag me', x: 90, y: 100, width: 170, height: 100 },
    {
      id: 'b',
      label: 'Collision body',
      x: 390,
      y: 130,
      width: 170,
      height: 100,
    },
    {
      id: 'c',
      label: 'Collision body',
      x: 640,
      y: 290,
      width: 170,
      height: 100,
    },
  ])
  const drag = useRef<Drag | null>(null)
  return (
    <div className="pointer-demo">
      <div className="pointer-note">
        Drag nodes into each other. Overlaps resolve immediately.
      </div>
      <svg
        viewBox="0 0 900 500"
        aria-label="Node collision canvas"
        onPointerMove={(event) => {
          const currentDrag = drag.current
          if (!currentDrag) return
          const point = svgPoint(event)
          setBoxes((current) =>
            resolveCollisions(
              current.map((box) =>
                box.id === currentDrag.id
                  ? {
                      ...box,
                      x: point.x - currentDrag.dx,
                      y: point.y - currentDrag.dy,
                    }
                  : box,
              ),
              currentDrag.id,
            ),
          )
        }}
        onPointerUp={() => {
          drag.current = null
        }}
      >
        {boxes.map((box) => (
          <g
            key={box.id}
            className="advanced-node"
            transform={`translate(${box.x} ${box.y})`}
            onPointerDown={(event) => {
              const point = svgPoint(event)
              drag.current = {
                id: box.id,
                dx: point.x - box.x,
                dy: point.y - box.y,
              }
              event.currentTarget.setPointerCapture?.(event.pointerId)
            }}
          >
            <rect width={box.width} height={box.height} rx="18" />
            <text x={box.width / 2} y={box.height / 2 + 5}>
              {box.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function resolveCollisions(boxes: Box[], movingId: string): Box[] {
  const moving = boxes.find((box) => box.id === movingId)
  if (!moving) return boxes
  return boxes.map((box) => {
    if (box.id === movingId || !overlaps(moving, box)) return box
    const horizontal = moving.x + moving.width / 2 < box.x + box.width / 2
    return {
      ...box,
      x: horizontal ? moving.x + moving.width + 16 : moving.x - box.width - 16,
    }
  })
}

const hierarchyNodes: FlowNode[] = [
  {
    id: 'root',
    label: 'API gateway',
    kind: 'hierarchy',
    x: 60,
    y: 180,
    width: 170,
    height: 90,
    color: '#ddd6fe',
  },
  {
    id: 'auth',
    label: 'Auth service',
    kind: 'hierarchy',
    x: 370,
    y: 60,
    width: 170,
    height: 90,
    color: '#dbeafe',
  },
  {
    id: 'orders',
    label: 'Order service',
    kind: 'hierarchy',
    x: 370,
    y: 300,
    width: 170,
    height: 90,
    color: '#ccfbf1',
  },
  {
    id: 'db',
    label: 'Primary database',
    kind: 'hierarchy',
    x: 700,
    y: 180,
    width: 170,
    height: 90,
    color: '#fef3c7',
  },
]

export function HierarchyPortsExample() {
  const [direction, setDirection] = useState<'horizontal' | 'vertical'>(
    'horizontal',
  )
  const [selection, setSelection] = useState<string[]>([])
  const [graph, setGraph] = useState<Graph>({
    nodes: hierarchyNodes,
    edges: [
      {
        id: 'r-a',
        source: 'root',
        target: 'auth',
        label: 'auth port',
        type: 'step',
      },
      {
        id: 'r-o',
        source: 'root',
        target: 'orders',
        label: 'orders port',
        type: 'step',
      },
      { id: 'a-d', source: 'auth', target: 'db', label: 'read', type: 'step' },
      {
        id: 'o-d',
        source: 'orders',
        target: 'db',
        label: 'write',
        type: 'step',
      },
    ],
  })
  return (
    <div className="hierarchy-demo">
      <div className="pointer-note">
        <label>
          Layout{' '}
          <select
            value={direction}
            onChange={(event) => {
              const next = event.target.value as 'horizontal' | 'vertical'
              setDirection(next)
              setGraph((current) => arrangeHierarchy(current, next))
            }}
          >
            <option value="horizontal">Horizontal hierarchy</option>
            <option value="vertical">Vertical hierarchy</option>
          </select>
        </label>
        <span>Drag nodes to refine the automatic multi-port layout.</span>
      </div>
      <div>
        <Canvas
          graph={graph}
          onChange={setGraph}
          selection={selection}
          onSelect={setSelection}
          tool="select"
          panOnDrag
          selectionOnDrag={false}
          snap={false}
          showMiniMap={false}
          contextMenu={false}
          renderNode={(item) => (
            <div className="ports-node">
              <strong>{item.label}</strong>
              <small>
                {item.id === 'root'
                  ? '2 output ports'
                  : item.id === 'db'
                    ? '2 input ports'
                    : 'input + output'}
              </small>
            </div>
          )}
        />
      </div>
    </div>
  )
}

function arrangeHierarchy(
  graph: Graph,
  direction: 'horizontal' | 'vertical',
): Graph {
  const horizontal = [
    { x: 60, y: 180 },
    { x: 370, y: 60 },
    { x: 370, y: 300 },
    { x: 700, y: 180 },
  ]
  const vertical = [
    { x: 365, y: 30 },
    { x: 160, y: 230 },
    { x: 570, y: 230 },
    { x: 365, y: 390 },
  ]
  const positions = direction === 'horizontal' ? horizontal : vertical
  return {
    ...graph,
    nodes: graph.nodes.map((item, index) => ({
      ...item,
      ...positions[index],
    })),
  }
}

const essentialsStart: Graph = {
  nodes: [
    {
      id: 'welcome',
      label: 'Tap or drag me',
      kind: 'process',
      x: 90,
      y: 120,
      width: 190,
      height: 100,
      color: '#ddd6fe',
    },
    {
      id: 'result',
      label: 'Connect here',
      kind: 'output',
      x: 520,
      y: 230,
      width: 190,
      height: 100,
      color: '#ccfbf1',
    },
  ],
  edges: [],
}

export function EssentialsLabExample() {
  const [graph, setGraph] = useState(essentialsStart)
  const [selection, setSelection] = useState<string[]>(['welcome'])
  const [saved, setSaved] = useState<Graph | null>(null)
  const [theme, setTheme] = useState<'base' | 'dark' | 'turbo'>('base')
  const [events, setEvents] = useState<string[]>(['Canvas ready'])
  const selected = graph.nodes.find((item) => item.id === selection[0])
  const change = (next: Graph) => {
    if (next.edges.length > graph.edges.length) {
      setEvents((current) => ['Connection completed', ...current].slice(0, 4))
    }
    setGraph(next)
  }
  return (
    <div className={`essentials-lab theme-${theme}`}>
      <div className="essentials-toolbar">
        <label>
          Theme
          <select
            aria-label="Example theme"
            value={theme}
            onChange={(event) =>
              setTheme(event.target.value as 'base' | 'dark' | 'turbo')
            }
          >
            <option value="base">Base</option>
            <option value="dark">Dark</option>
            <option value="turbo">Neon accent</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setSaved(structuredClone(graph))
            setEvents((current) => ['Snapshot saved', ...current].slice(0, 4))
          }}
        >
          Save snapshot
        </button>
        <button
          type="button"
          disabled={!saved}
          onClick={() => {
            if (!saved) return
            setGraph(structuredClone(saved))
            setEvents((current) =>
              ['Snapshot restored', ...current].slice(0, 4),
            )
          }}
        >
          Restore
        </button>
        {selected && (
          <div className="node-toolbar-demo">
            <input
              aria-label="Selected node label"
              value={selected.label}
              onChange={(event) =>
                setGraph((current) => ({
                  ...current,
                  nodes: current.nodes.map((item) =>
                    item.id === selected.id
                      ? { ...item, label: event.target.value }
                      : item,
                  ),
                }))
              }
            />
            <button
              type="button"
              onClick={() => {
                const copy = {
                  ...selected,
                  id: `${selected.id}-copy-${graph.nodes.length}`,
                  x: selected.x + 45,
                  y: selected.y + 45,
                }
                setGraph((current) => ({
                  ...current,
                  nodes: [...current.nodes, copy],
                }))
                setSelection([copy.id])
              }}
            >
              Duplicate
            </button>
          </div>
        )}
      </div>
      <div className="essentials-body">
        <Canvas
          graph={graph}
          onChange={change}
          selection={selection}
          onSelect={setSelection}
          tool="select"
          panOnDrag
          selectionOnDrag={false}
          snap={false}
          showMiniMap={false}
          contextMenu
        />
        <aside>
          <strong>Connection events</strong>
          <p>Tap the source and target handles to connect on touch devices.</p>
          <ol>
            {events.map((event, index) => (
              <li key={`${event}-${index}`}>{event}</li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  )
}
