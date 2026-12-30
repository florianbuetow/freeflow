import { svgPoint } from './svgCoordinates'
import { useRef, useState } from 'react'
import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  EdgeToolbar,
  Handle,
  MarkerType,
  Position,
  Freeflow,
  addEdge,
  getBezierPath,
  reconnectEdge,
  useEdgesState,
  useNodesState,
  useNodeConnections,
  useFreeflow,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '../freeflow/index'

type RuleMode = 'limit' | 'cycles' | 'validation'

const ruleNodes: Node[] = [
  {
    id: 'A',
    type: 'rule',
    position: { x: 30, y: 120 },
    data: { label: 'A' },
    width: 140,
    height: 64,
  },
  {
    id: 'B',
    type: 'rule',
    position: { x: 300, y: 25 },
    data: { label: 'B' },
    width: 140,
    height: 64,
  },
  {
    id: 'C',
    type: 'rule',
    position: { x: 300, y: 215 },
    data: { label: 'C' },
    width: 140,
    height: 64,
  },
  {
    id: 'D',
    type: 'rule',
    position: { x: 570, y: 120 },
    data: { label: 'D' },
    width: 140,
    height: 64,
  },
]

function RuleNode({ id, data }: NodeProps) {
  const outgoing = useNodeConnections({ id, handleType: 'source' })
  const maximum =
    typeof data.maximumConnections === 'number'
      ? data.maximumConnections
      : Number.POSITIVE_INFINITY
  return (
    <div className="distinct-rule-node">
      <Handle
        id="in"
        type="target"
        position={Position.Left}
        aria-label={`Connect to ${id}`}
      />
      <strong>{String(data.label)}</strong>
      <Handle
        id="out"
        type="source"
        position={Position.Right}
        aria-label={`Connect from ${id}`}
        isConnectable={outgoing.length < maximum}
      />
    </div>
  )
}

function reaches(edges: Edge[], start: string, goal: string) {
  const queue = [start],
    visited = new Set<string>()
  while (queue.length) {
    const id = queue.shift()!
    if (id === goal) return true
    if (visited.has(id)) continue
    visited.add(id)
    queue.push(
      ...edges.filter((edge) => edge.source === id).map((edge) => edge.target),
    )
  }
  return false
}

export function ConnectionRuleExample({ mode }: { mode: RuleMode }) {
  const initialEdges: Edge[] =
    mode === 'cycles'
      ? [
          { id: 'A-B', source: 'A', target: 'B' },
          { id: 'B-C', source: 'B', target: 'C' },
        ]
      : []
  const [nodes, , onNodesChange] = useNodesState(
    ruleNodes.map((node) =>
      mode === 'limit' && node.id === 'A'
        ? { ...node, data: { ...node.data, maximumConnections: 2 } }
        : node,
    ),
  )
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const [message, setMessage] = useState(
    mode === 'limit'
      ? 'A can create two outgoing connections.'
      : mode === 'cycles'
        ? 'Connections that return to an ancestor are blocked.'
        : 'Only B accepts new connections.',
  )
  const valid = (connection: Connection) => {
    const accepted =
      connection.source !== connection.target &&
      (mode === 'validation'
        ? connection.target === 'B'
        : mode === 'limit'
          ? edges.filter((edge) => edge.source === connection.source).length < 2
          : !reaches(edges, connection.target, connection.source))
    if (!accepted)
      setMessage(
        mode === 'limit'
          ? 'Connection limit reached.'
          : mode === 'cycles'
            ? 'Cycle rejected.'
            : 'Validation rejected this target.',
      )
    return accepted
  }
  const connect = (connection: Connection) => {
    setEdges((current) => addEdge(connection, current))
    setMessage(`Connected ${connection.source} to ${connection.target}.`)
  }
  return (
    <div className="distinct-demo">
      <output aria-live="polite">{message}</output>
      <Freeflow
        nodes={nodes}
        edges={edges}
        nodeTypes={{ rule: RuleNode }}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={connect}
        isValidConnection={valid}
        fitView
      >
        <Background />
        <Controls />
      </Freeflow>
    </div>
  )
}

type EdgeMode = 'custom' | 'delete' | 'labels' | 'toolbar' | 'markers'

const edgeNodes: Node[] = [
  {
    id: 'one',
    type: 'input',
    position: { x: 30, y: 35 },
    data: { label: 'One' },
    width: 140,
    height: 56,
    sourcePosition: Position.Right,
  },
  {
    id: 'two',
    position: { x: 370, y: 35 },
    data: { label: 'Two' },
    width: 140,
    height: 56,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
  },
  {
    id: 'three',
    type: 'output',
    position: { x: 710, y: 210 },
    data: { label: 'Three' },
    width: 140,
    height: 56,
    targetPosition: Position.Left,
  },
]

function ButtonEdge(props: EdgeProps) {
  const api = useFreeflow()
  const [path, x, y] = getBezierPath(props)
  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        style={props.style}
        markerStart={props.markerStart}
        markerEnd={props.markerEnd}
      />
      <EdgeLabelRenderer>
        <button
          className="distinct-edge-label"
          style={{
            transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`,
          }}
          onClick={() => void api.deleteElements({ edges: [{ id: props.id }] })}
        >
          Remove edge
        </button>
      </EdgeLabelRenderer>
    </>
  )
}

function HtmlLabelEdge(props: EdgeProps) {
  const [path, x, y] = getBezierPath(props)
  const api = useFreeflow()
  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        style={props.style}
        markerStart={props.markerStart}
        markerEnd={props.markerEnd}
      />
      <EdgeLabelRenderer>
        <button
          className="distinct-edge-label"
          style={{
            transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`,
          }}
          onClick={() => api.updateEdgeData(props.id, { clicked: true })}
        >
          {props.data?.clicked ? 'Label clicked' : 'Interactive HTML label'}
        </button>
      </EdgeLabelRenderer>
    </>
  )
}

function ToolbarEdge(props: EdgeProps) {
  const [path, x, y] = getBezierPath(props)
  const api = useFreeflow()
  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        style={props.style}
        markerStart={props.markerStart}
        markerEnd={props.markerEnd}
      />
      <EdgeToolbar edgeId={props.id} x={x} y={y} isVisible>
        <button
          onClick={() => api.updateEdgeData(props.id, { approved: true })}
        >
          {props.data?.approved ? 'Approved' : 'Approve'}
        </button>
        <button
          onClick={() => void api.deleteElements({ edges: [{ id: props.id }] })}
        >
          Delete
        </button>
      </EdgeToolbar>
    </>
  )
}

export function EdgeFeatureExample({ mode }: { mode: EdgeMode }) {
  const initialEdges: Edge[] =
    mode === 'markers'
      ? [
          {
            id: 'arrow',
            source: 'one',
            target: 'two',
            label: 'closed arrow',
            markerEnd: { type: MarkerType.ArrowClosed, color: '#7655b6' },
          },
          {
            id: 'open',
            source: 'two',
            target: 'three',
            label: 'open arrow',
            markerStart: { type: MarkerType.Arrow },
          },
        ]
      : [
          {
            id: 'feature-edge',
            source: 'one',
            target: 'two',
            type:
              mode === 'custom'
                ? 'button'
                : mode === 'labels'
                  ? 'label'
                  : mode === 'toolbar'
                    ? 'toolbar'
                    : undefined,
            label: mode === 'delete' ? 'Reconnect me' : undefined,
          },
        ]
  const [nodes, , onNodesChange] = useNodesState(edgeNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const reconnectSucceeded = useRef(true)
  const [message, setMessage] = useState(
    mode === 'delete'
      ? 'Drag an endpoint into empty space to delete, or drag between handles to connect.'
      : `${initialEdges.length} ${initialEdges.length === 1 ? 'edge' : 'edges'}`,
  )
  return (
    <div className="distinct-demo">
      <div className="distinct-demo__bar">
        <output>{message}</output>
        {mode === 'delete' && (
          <button
            type="button"
            onClick={() => {
              setEdges(initialEdges)
              setMessage(
                'Edge restored. Drag an endpoint into empty space to delete, or drag between handles to connect.',
              )
            }}
          >
            Reset edge
          </button>
        )}
      </div>
      <Freeflow
        nodes={nodes}
        edges={edges}
        edgeTypes={{
          button: ButtonEdge,
          label: HtmlLabelEdge,
          toolbar: ToolbarEdge,
        }}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={(connection) => {
          setEdges((current) =>
            addEdge(
              mode === 'delete'
                ? { ...connection, label: 'Reconnect me' }
                : connection,
              current,
            ),
          )
          if (mode === 'delete') {
            setMessage(
              'Edge connected. Drag an endpoint into empty space to delete it.',
            )
          }
        }}
        onReconnectStart={() => {
          reconnectSucceeded.current = false
        }}
        onReconnect={(oldEdge, connection) => {
          reconnectSucceeded.current = true
          setEdges((current) => reconnectEdge(oldEdge, connection, current))
          if (mode === 'delete') {
            setMessage('Edge reconnected.')
          }
        }}
        onReconnectEnd={(_event, oldEdge) => {
          if (!reconnectSucceeded.current) {
            setEdges((current) =>
              current.filter((edge) => edge.id !== oldEdge.id),
            )
            setMessage('Edge deleted after drop on pane.')
          }
          reconnectSucceeded.current = true
        }}
        fitView
      >
        <Background />
        <Controls />
      </Freeflow>
    </div>
  )
}

type FloatingMode = 'floating' | 'simple' | 'intersection'
type Box = {
  id: string
  label: string
  x: number
  y: number
  width: number
  height: number
}

function center(box: Box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

function flexible(from: Box, to: Box) {
  const a = center(from),
    b = center(to),
    dx = b.x - a.x,
    dy = b.y - a.y,
    scale =
      1 /
      Math.max(
        Math.abs(dx) / (from.width / 2),
        Math.abs(dy) / (from.height / 2),
        0.001,
      )
  return { x: a.x + dx * scale, y: a.y + dy * scale }
}

function fixed(from: Box, to: Box) {
  const a = center(from),
    b = center(to),
    dx = b.x - a.x,
    dy = b.y - a.y
  return Math.abs(dx) > Math.abs(dy)
    ? { x: dx > 0 ? from.x + from.width : from.x, y: a.y }
    : { x: a.x, y: dy > 0 ? from.y + from.height : from.y }
}

function crosses(
  a: { x: number; y: number },
  b: { x: number; y: number },
  box: Box,
) {
  const steps = 80
  for (let index = 0; index <= steps; index += 1) {
    const x = a.x + ((b.x - a.x) * index) / steps,
      y = a.y + ((b.y - a.y) * index) / steps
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

export function FloatingEdgeExample({ mode }: { mode: FloatingMode }) {
  const [boxes, setBoxes] = useState<Box[]>([
    { id: 'source', label: 'Source', x: 70, y: 190, width: 160, height: 90 },
    { id: 'target', label: 'Target', x: 665, y: 190, width: 160, height: 90 },
    {
      id: 'detector',
      label: 'Drop me on the edge',
      x: 360,
      y: 55,
      width: 180,
      height: 80,
    },
  ])
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const [split, setSplit] = useState(false)
  const source = boxes[0],
    target = boxes[1],
    detector = boxes[2],
    locate = mode === 'simple' ? fixed : flexible,
    start = locate(source, target),
    end = locate(target, source),
    hit = crosses(start, end, detector)
  return (
    <div className="distinct-floating">
      <output>
        {mode === 'intersection'
          ? split
            ? 'Edge split at dropped node.'
            : hit
              ? 'Node intersects edge.'
              : 'Drag the detector onto the edge.'
          : mode === 'simple'
            ? 'Endpoints use the closest fixed sides.'
            : 'Endpoints follow the node boundaries continuously.'}
      </output>
      <svg
        viewBox="0 0 900 500"
        aria-label={`${mode} edge canvas`}
        onPointerMove={(event) => {
          if (!drag.current) return
          const next = svgPoint(event),
            active = drag.current
          setBoxes((current) =>
            current.map((box) =>
              box.id === active.id
                ? { ...box, x: next.x - active.dx, y: next.y - active.dy }
                : box,
            ),
          )
        }}
        onPointerUp={() => {
          if (mode === 'intersection' && drag.current?.id === 'detector' && hit)
            setSplit(true)
          drag.current = null
        }}
      >
        {split ? (
          <>
            <path
              className="advanced-edge hit"
              d={`M ${start.x} ${start.y} L ${center(detector).x} ${center(detector).y}`}
            />
            <path
              className="advanced-edge hit"
              d={`M ${center(detector).x} ${center(detector).y} L ${end.x} ${end.y}`}
            />
          </>
        ) : (
          <path
            className={hit ? 'advanced-edge hit' : 'advanced-edge'}
            d={`M ${start.x} ${start.y} L ${end.x} ${end.y}`}
          />
        )}
        {boxes
          .filter((box) => mode === 'intersection' || box.id !== 'detector')
          .map((box) => (
            <g
              key={box.id}
              className={`advanced-node${box.id === 'detector' && hit ? ' intersecting' : ''}`}
              transform={`translate(${box.x} ${box.y})`}
              onPointerDown={(event) => {
                const next = svgPoint(event)
                drag.current = {
                  id: box.id,
                  dx: next.x - box.x,
                  dy: next.y - box.y,
                }
                event.currentTarget.setPointerCapture?.(event.pointerId)
              }}
            >
              <rect width={box.width} height={box.height} rx="14" />
              <text x={box.width / 2} y={box.height / 2 + 5}>
                {box.label}
              </text>
            </g>
          ))}
      </svg>
    </div>
  )
}
