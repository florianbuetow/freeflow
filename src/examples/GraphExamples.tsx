import { diagramScale } from '../freeflow/canvas/sharedDiagram'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import Canvas, {
  type CanvasConnection,
  type CanvasEdgeGeometry,
  type CanvasHandle,
  type Viewport,
} from '../freeflow/canvas/Canvas'
import { ConnectorButton } from '../freeflow/canvas/ConnectorButton'
import type { FlowEdge, FlowNode, Graph } from '../freeflow/canvas/model'
import {
  Background,
  Controls,
  BaseEdge,
  Position,
  Freeflow,
  getBezierPath,
  useEdgesState,
  useNodesState,
  useFreeflow,
  type Edge,
  type EdgeProps,
  type Node,
} from '../freeflow/index'
import './Examples.css'

const colors = {
  violet: '#ddd6fe',
  blue: '#dbeafe',
  mint: '#ccfbf1',
  amber: '#fef3c7',
  rose: '#ffe4e6',
}

function node(
  id: string,
  label: string,
  x: number,
  y: number,
  color = colors.blue,
  kind = 'process',
): FlowNode {
  return { id, label, kind, x, y, width: 170, height: 88, color }
}

function edge(
  id: string,
  source: string,
  target: string,
  label = '',
): FlowEdge {
  return { id, source, target, label, type: 'bezier' }
}

function DemoCanvas({
  graph,
  onChange,
  selection,
  onSelect,
  renderNode,
  viewport,
  onViewportChange,
  onConnectStart,
  onNodeDragStart,
  onNodeDrag,
  onNodeDragStop,
  renderEdge,
  panOnDrag = true,
  onConnectEnd,
  handles,
  customHandleNodeIds,
  onHandleConnect,
  edgeHandles,
}: {
  graph: Graph
  onChange: (graph: Graph) => void
  selection: string[]
  onSelect: (ids: string[]) => void
  renderNode?: (node: FlowNode) => ReactNode
  viewport?: Viewport
  onViewportChange?: (viewport: Viewport) => void
  onConnectStart?: ComponentProps<typeof Canvas>['onConnectStart']
  onNodeDragStart?: ComponentProps<typeof Canvas>['onNodeDragStart']
  onNodeDrag?: ComponentProps<typeof Canvas>['onNodeDrag']
  onNodeDragStop?: ComponentProps<typeof Canvas>['onNodeDragStop']
  renderEdge?: (edge: FlowEdge, geometry: CanvasEdgeGeometry) => ReactNode
  panOnDrag?: boolean
  onConnectEnd?: (
    event: ReactPointerEvent,
    connection: {
      source: string
      target: string
      sourceHandle: string | null
      targetHandle: string | null
    } | null,
  ) => void
  handles?: CanvasHandle[]
  customHandleNodeIds?: string[]
  onHandleConnect?: (connection: CanvasConnection) => void
  edgeHandles?: Record<
    string,
    { sourceHandle?: string | null; targetHandle?: string | null }
  >
}) {
  return (
    <div className="example-canvas">
      <Canvas
        graph={graph}
        onChange={onChange}
        selection={selection}
        onSelect={onSelect}
        tool="select"
        snap={false}
        renderNode={renderNode}
        viewport={viewport}
        onViewportChange={onViewportChange}
        onConnectStart={onConnectStart}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        renderEdge={renderEdge}
        panOnDrag={panOnDrag}
        selectionOnDrag={!panOnDrag}
        onConnectEnd={onConnectEnd}
        handles={handles}
        customHandleNodeIds={customHandleNodeIds}
        onHandleConnect={onHandleConnect}
        edgeHandles={edgeHandles}
        showMiniMap={false}
        contextMenu={false}
      />
    </div>
  )
}

const schemaGraph: Graph = {
  nodes: [
    {
      ...node('users', 'users', 40, 80, colors.violet, 'database'),
      width: 220,
      height: 140,
    },
    {
      ...node('orders', 'orders', 350, 30, colors.blue, 'database'),
      width: 220,
      height: 140,
    },
    {
      ...node('products', 'products', 660, 120, colors.mint, 'database'),
      width: 220,
      height: 140,
    },
  ],
  edges: [
    {
      ...edge('user-orders', 'users', 'orders', '1 : many'),
      freeflow: { sourceHandle: 'users-0-out', targetHandle: 'orders-1-in' },
    },
    {
      ...edge('order-products', 'orders', 'products', 'many : 1'),
      freeflow: {
        sourceHandle: 'orders-2-out',
        targetHandle: 'products-0-in',
      },
    },
  ],
}

const columns: Record<string, string[]> = {
  users: ['id · uuid · PK', 'email · text', 'created_at · time'],
  orders: ['id · uuid · PK', 'user_id · uuid · FK', 'product_id · uuid · FK'],
  products: ['id · uuid · PK', 'name · text', 'price · decimal'],
}

export function DatabaseSchemaExample() {
  const [graph, setGraph] = useState(schemaGraph)
  const [selection, setSelection] = useState<string[]>([])
  const handles = graph.nodes.flatMap((table) =>
    columns[table.id].flatMap((_, index) => [
      {
        nodeId: table.id,
        id: `${table.id}-${index}-in`,
        type: 'target' as const,
        x: table.x,
        y: table.y + 55 + index * 28,
        position: 'left' as const,
      },
      {
        nodeId: table.id,
        id: `${table.id}-${index}-out`,
        type: 'source' as const,
        x: table.x + table.width,
        y: table.y + 55 + index * 28,
        position: 'right' as const,
      },
    ]),
  )
  return (
    <DemoCanvas
      graph={graph}
      onChange={setGraph}
      selection={selection}
      onSelect={setSelection}
      handles={handles}
      customHandleNodeIds={graph.nodes.map((item) => item.id)}
      edgeHandles={Object.fromEntries(
        graph.edges.map((item) => [
          item.id,
          {
            sourceHandle:
              typeof item.freeflow?.sourceHandle === 'string'
                ? item.freeflow.sourceHandle
                : null,
            targetHandle:
              typeof item.freeflow?.targetHandle === 'string'
                ? item.freeflow.targetHandle
                : null,
          },
        ]),
      )}
      onHandleConnect={(connection) => {
        if (
          graph.edges.some(
            (item) =>
              item.source === connection.source &&
              item.target === connection.target,
          )
        )
          return
        setGraph((current) => ({
          ...current,
          edges: [
            ...current.edges,
            {
              ...edge(
                `column-${connection.source}-${connection.target}`,
                connection.source,
                connection.target,
                'column relation',
              ),
              freeflow: {
                sourceHandle: connection.sourceHandle,
                targetHandle: connection.targetHandle,
              },
            },
          ],
        }))
      }}
      renderNode={(item) => (
        <div className="schema-node">
          <strong>{item.label}</strong>
          {columns[item.id].map((column, index) => (
            <span key={column} className="schema-column">
              <ConnectorButton
                type="button"
                className="schema-handle schema-handle-target"
                aria-label={`Connect to ${item.id}.${column}`}
                data-flow-handle=""
                data-node-id={item.id}
                data-handle-id={`${item.id}-${index}-in`}
                data-handle-type="target"
                data-handle-position="left"
              />
              {column}
              <ConnectorButton
                type="button"
                className="schema-handle schema-handle-source"
                aria-label={`Connect from ${item.id}.${column}`}
                data-flow-handle=""
                data-node-id={item.id}
                data-handle-id={`${item.id}-${index}-out`}
                data-handle-type="source"
                data-handle-position="right"
              />
            </span>
          ))}
        </div>
      )}
    />
  )
}

const slides = [
  {
    eyebrow: '01 · Discover',
    title: 'Map the opportunity',
    copy: 'Bring customer signals, market context, and assumptions into one shared view.',
    color: '#222b45',
  },
  {
    eyebrow: '02 · Decide',
    title: 'Choose a direction',
    copy: 'Compare options against outcomes before the team commits engineering time.',
    color: '#5b3cc4',
  },
  {
    eyebrow: '03 · Deliver',
    title: 'Ship with confidence',
    copy: 'Turn the chosen route into a visible sequence of owners and milestones.',
    color: '#147d6c',
  },
]

export function SlideshowExample() {
  const [index, setIndex] = useState(0)
  const [viewport, setViewport] = useState<Viewport>({
    x: 40,
    y: 120,
    zoom: 1,
  })
  const slide = slides[index]
  const graph: Graph = {
    nodes: slides.map((item, itemIndex) =>
      node(
        `slide-${itemIndex}`,
        item.title,
        itemIndex * 680,
        120,
        item.color,
        'slide',
      ),
    ),
    edges: [
      edge('slide-0-1', 'slide-0', 'slide-1'),
      edge('slide-1-2', 'slide-1', 'slide-2'),
    ],
  }
  const go = (next: number) => {
    const destination = (next + slides.length) % slides.length
    setIndex(destination)
    setViewport({ x: 40 - destination * 680, y: 120, zoom: 1 })
  }
  return (
    <div className="slideshow">
      <article style={{ background: slide.color }}>
        <small>{slide.eyebrow}</small>
        <h2>{slide.title}</h2>
        <p>{slide.copy}</p>
      </article>
      <footer>
        <button type="button" onClick={() => go(index - 1)}>
          Previous
        </button>
        <span>
          {index + 1} / {slides.length}
        </span>
        <button type="button" onClick={() => go(index + 1)}>
          Next
        </button>
      </footer>
      <div className="example-canvas slideshow-canvas">
        <Canvas
          graph={graph}
          onChange={() => undefined}
          selection={[`slide-${index}`]}
          onSelect={() => undefined}
          tool="select"
          snap={false}
          viewport={viewport}
          onViewportChange={setViewport}
          showMiniMap={false}
          contextMenu={false}
        />
      </div>
    </div>
  )
}

const animationNodes: Node[] = [
  {
    id: 'animation-start',
    position: { x: 0, y: 0 },
    data: { label: 'A' },
    sourcePosition: Position.Bottom,
  },
  {
    id: 'animation-end',
    position: { x: 230, y: 170 },
    data: { label: 'B' },
    targetPosition: Position.Top,
  },
]
const animationFollowerId = 'animation-follower'
const animationFollower: Node = {
  id: animationFollowerId,
  type: 'motionFollower',
  position: { x: 0, y: 0 },
  data: { label: 'C' },
  width: 84,
  height: 48,
  className: 'animation-follower',
  draggable: false,
  selectable: false,
  connectable: false,
  style: { offsetRotate: '0deg', pointerEvents: 'none' },
}

function MotionFollower() {
  const marker = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const node = marker.current?.closest('.freeflow__node')
    if (!node) throw new Error('Animated node is missing')
    const animation = node.animate(
      [{ offsetDistance: '0%' }, { offsetDistance: '100%' }],
      { duration: 2300, iterations: Infinity, easing: 'linear' },
    )
    return () => animation.cancel()
  }, [])
  return (
    <span ref={marker} className="motion-follower-label">
      C
    </span>
  )
}

function SvgMotionEdge(props: EdgeProps) {
  const [path] = getBezierPath(props)
  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        className="flow-edge"
        interactionWidth={0}
      />
      <circle r="6" fill="#7540ab" pointerEvents="none">
        <animateMotion path={path} dur="2.3s" repeatCount="indefinite" />
      </circle>
    </>
  )
}

function NodeMotionEdge(props: EdgeProps) {
  const api = useFreeflow()
  const [path] = getBezierPath(props)
  const lastPath = useRef('')
  useEffect(() => {
    if (lastPath.current === path) return
    lastPath.current = path
    api.updateNode(animationFollowerId, (node) => ({
      style: { ...node.style, offsetPath: `path("${path}")` },
    }))
  }, [api, path])
  return (
    <BaseEdge
      id={props.id}
      path={path}
      className="flow-edge"
      interactionWidth={0}
    />
  )
}

const animationEdgeTypes = {
  svgMotion: SvgMotionEdge,
  nodeMotion: NodeMotionEdge,
}
const animationNodeTypes = { motionFollower: MotionFollower }
type AnimationTechnique = 'default' | keyof typeof animationEdgeTypes

function EdgeAnimationCanvas({ technique }: { technique: AnimationTechnique }) {
  const [nodes, , onNodesChange] = useNodesState(
    technique === 'nodeMotion'
      ? [...animationNodes, animationFollower]
      : animationNodes,
  )
  const [edges, , onEdgesChange] = useEdgesState<Edge>([
    {
      id: 'animation',
      source: 'animation-start',
      target: 'animation-end',
      type: technique,
      animated: technique === 'default',
    },
  ])
  const visibleNodes = useMemo(
    () =>
      edges.length
        ? nodes
        : nodes.filter((item) => item.id !== animationFollowerId),
    [edges.length, nodes],
  )
  return (
    <div className="example-canvas">
      <Freeflow
        nodes={visibleNodes}
        edges={edges}
        nodeTypes={animationNodeTypes}
        edgeTypes={animationEdgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        fitView
      >
        <Background />
        <Controls />
      </Freeflow>
    </div>
  )
}

export function AnimatingEdgesExample() {
  const [technique, setTechnique] = useState<AnimationTechnique | 'traffic'>(
    'default',
  )
  return (
    <div className="stacked-demo">
      <label className="inline-control">
        Animation technique
        <select
          value={technique}
          onChange={(event) =>
            setTechnique(event.target.value as typeof technique)
          }
        >
          <option value="default">Built-in animation</option>
          <option value="svgMotion">SVG motion</option>
          <option value="nodeMotion">Node motion</option>
          <option value="traffic">Service traffic</option>
        </select>
      </label>
      {technique === 'traffic' ? (
        <DataEdgesExample />
      ) : (
        <EdgeAnimationCanvas key={technique} technique={technique} />
      )}
    </div>
  )
}

function DataEdgesExample() {
  const [live, setLive] = useState(true)
  const [traffic, setTraffic] = useState(64)
  return (
    <div className={live ? 'traffic-demo is-live' : 'traffic-demo'}>
      <div className="traffic-toolbar">
        <label>
          <input
            type="checkbox"
            checked={live}
            onChange={(event) => setLive(event.target.checked)}
          />{' '}
          Animate traffic
        </label>
        <label>
          Throughput{' '}
          <input
            aria-label="Throughput"
            type="range"
            min="10"
            max="100"
            value={traffic}
            onChange={(event) => setTraffic(Number(event.target.value))}
          />
        </label>
      </div>
      <svg viewBox="0 0 760 330" role="img" aria-label="Live service traffic">
        <path
          id="traffic-search"
          className="traffic-edge"
          style={{ strokeWidth: 2 + traffic / 24 }}
          d="M180 165 C280 165 260 85 380 85"
        />
        <path
          id="traffic-billing"
          className="traffic-edge secondary"
          style={{ strokeWidth: 2 + traffic / 35 }}
          d="M180 165 C280 165 260 245 380 245"
        />
        <path
          id="search-data"
          className="traffic-edge"
          style={{ strokeWidth: 2 + traffic / 28 }}
          d="M500 85 C590 85 580 165 660 165"
        />
        <path
          id="billing-data"
          className="traffic-edge secondary"
          style={{ strokeWidth: 2 + traffic / 42 }}
          d="M500 245 C590 245 580 165 660 165"
        />
        {live && (
          <g className="traffic-tokens" aria-label="Moving traffic tokens">
            {[
              ['traffic-search', '0s'],
              ['traffic-billing', '-0.7s'],
              ['search-data', '-0.35s'],
              ['billing-data', '-1.1s'],
            ].map(([pathId, begin]) => (
              <circle key={pathId} r="5">
                <animateMotion
                  dur="1.6s"
                  begin={begin}
                  repeatCount="indefinite"
                >
                  <mpath href={`#${pathId}`} />
                </animateMotion>
              </circle>
            ))}
          </g>
        )}
        <g>
          <rect x="40" y="125" width="140" height="80" rx="18" />
          <text x="110" y="157">
            Gateway
          </text>
          <text className="sub" x="110" y="181">
            {traffic * 18} req/s
          </text>
        </g>
        <g>
          <rect x="380" y="45" width="120" height="80" rx="18" />
          <text x="440" y="78">
            Search
          </text>
          <text className="sub" x="440" y="101">
            28 ms
          </text>
        </g>
        <g>
          <rect x="380" y="205" width="120" height="80" rx="18" />
          <text x="440" y="238">
            Billing
          </text>
          <text className="sub" x="440" y="261">
            42 ms
          </text>
        </g>
        <g>
          <rect x="660" y="125" width="80" height="80" rx="18" />
          <text x="700" y="159">
            Data
          </text>
          <text className="sub" x="700" y="183">
            99.9%
          </text>
        </g>
      </svg>
    </div>
  )
}

const proximityStart: Graph = {
  nodes: [
    node('one', 'Alpha', 60, 70, colors.violet),
    node('two', 'Beta', 390, 95, colors.mint),
    node('three', 'Gamma', 220, 290, colors.amber),
  ],
  edges: [],
}

export function ProximityExample() {
  const [graph, setGraph] = useState(proximityStart)
  const [selection, setSelection] = useState<string[]>([])
  const [distance, setDistance] = useState(150)
  const drag = useRef<'ready' | 'moved' | 'cancelled'>('ready')
  const [preview, setPreview] = useState<FlowEdge | null>(null)

  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || drag.current !== 'moved') return
      drag.current = 'cancelled'
      setPreview(null)
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [])

  function candidate(dragged: FlowNode) {
    let closest: FlowNode | undefined
    let range = distance
    for (const other of graph.nodes) {
      if (other.id === dragged.id) continue
      const gap = Math.hypot(dragged.x - other.x, dragged.y - other.y)
      if (gap >= range) continue
      closest = other
      range = gap
    }
    if (
      !closest ||
      graph.edges.some(
        ({ source, target }) =>
          (source === dragged.id && target === closest.id) ||
          (target === dragged.id && source === closest.id),
      )
    )
      return null
    const [source, target] =
      dragged.x <= closest.x
        ? [dragged.id, closest.id]
        : [closest.id, dragged.id]
    return edge(`near-${source}-${target}`, source, target)
  }

  return (
    <div className="stacked-demo">
      <label className="inline-control">
        Connection distance{' '}
        <input
          aria-label="Connection distance"
          type="range"
          min="140"
          max="500"
          value={distance}
          onChange={(event) => {
            setDistance(Number(event.target.value))
            setPreview(null)
          }}
        />
        <strong>{distance}px</strong>
      </label>
      <DemoCanvas
        graph={preview ? { ...graph, edges: [...graph.edges, preview] } : graph}
        onChange={(next) =>
          setGraph({
            ...next,
            edges: next.edges.filter((item) => item.id !== preview?.id),
          })
        }
        selection={selection}
        onSelect={setSelection}
        onNodeDragStart={() => {
          drag.current = 'ready'
        }}
        onNodeDrag={(_, dragged) => {
          if (drag.current === 'cancelled') return
          drag.current = 'moved'
          setPreview(candidate(dragged))
        }}
        onNodeDragStop={(event, dragged) => {
          const connection =
            event.type === 'pointerup' && drag.current === 'moved'
              ? candidate(dragged)
              : null
          drag.current = 'ready'
          setPreview(null)
          if (connection)
            setGraph((current) => ({
              ...current,
              edges: [...current.edges, connection],
            }))
        }}
        renderEdge={(item, { path }) =>
          item.id === preview?.id ? (
            <path
              className="proximity-candidate"
              d={path}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="2 5"
              pointerEvents="none"
            />
          ) : null
        }
      />
      <p className="example-result">
        Drag nodes closer together. {graph.edges.length} proximity connections
        active.
      </p>
    </div>
  )
}

const validationStart: Graph = {
  nodes: [
    node('ingest', 'Ingest', 40, 100, colors.violet),
    node('clean', 'Clean', 300, 40, colors.blue),
    node('review', 'Review', 300, 240, colors.amber),
    node('publish', 'Publish', 570, 130, colors.mint),
  ],
  edges: [edge('ingest-clean', 'ingest', 'clean')],
}

export function ValidationExample() {
  const [graph, setGraph] = useState(validationStart)
  const [selection, setSelection] = useState<string[]>([])
  const [source, setSource] = useState('clean')
  const [target, setTarget] = useState('publish')
  const [message, setMessage] = useState(
    'Choose two nodes to validate a connection.',
  )
  const connect = (nextSource = source, nextTarget = target) => {
    setSource(nextSource)
    setTarget(nextTarget)
    if (nextSource === nextTarget)
      return setMessage('A node cannot connect to itself.')
    if (
      graph.edges.some(
        (candidate) =>
          candidate.source === nextSource && candidate.target === nextTarget,
      )
    )
      return setMessage('That connection already exists.')
    if (
      graph.edges.filter((candidate) => candidate.source === nextSource)
        .length >= 2
    )
      return setMessage(
        'Connection limit reached. Each node can have two outputs.',
      )
    if (wouldCreateCycle(graph, nextSource, nextTarget))
      return setMessage('Connection blocked because it would create a cycle.')
    setGraph({
      ...graph,
      edges: [
        ...graph.edges,
        edge(
          `valid-${nextSource}-${nextTarget}`,
          nextSource,
          nextTarget,
          'valid',
        ),
      ],
    })
    setMessage('Connection accepted.')
  }
  return (
    <div className="stacked-demo">
      <div className="validation-bar">
        <label>
          From{' '}
          <select
            value={source}
            onChange={(event) => setSource(event.target.value)}
          >
            {graph.nodes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          To{' '}
          <select
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          >
            {graph.nodes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => connect()}>
          Validate connection
        </button>
        <output>{message}</output>
      </div>
      <DemoCanvas
        graph={graph}
        onChange={setGraph}
        selection={selection}
        onSelect={setSelection}
        onHandleConnect={(connection) =>
          connect(connection.source, connection.target)
        }
      />
    </div>
  )
}

function wouldCreateCycle(
  graph: Graph,
  source: string,
  target: string,
): boolean {
  const reachable = new Set([target])
  const queue = [target]
  while (queue.length) {
    const current = queue.shift()
    for (const candidate of graph.edges.filter(
      (item) => item.source === current,
    ))
      if (!reachable.has(candidate.target)) {
        if (candidate.target === source) return true
        reachable.add(candidate.target)
        queue.push(candidate.target)
      }
  }
  return reachable.has(source)
}

export function EdgeDropExample() {
  const [graph, setGraph] = useState<Graph>({
    nodes: [
      node('start', 'Start here', 60, 180, colors.violet),
      node('second', 'Second node', 320, 100, colors.blue),
    ],
    edges: [],
  })
  const [selection, setSelection] = useState<string[]>([])
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 })
  const nextDrop = useRef(1)
  const start = useRef<{ nodeId: string; handleId: string | null } | null>(null)
  const handles: CanvasHandle[] = graph.nodes.flatMap((item) => [
    {
      nodeId: item.id,
      id: 'output',
      type: 'source',
      position: 'right',
      x: item.x + item.width,
      y: item.y + item.height / 4,
    },
    {
      nodeId: item.id,
      id: 'input',
      type: 'target',
      position: 'left',
      x: item.x,
      y: item.y + item.height / 2,
    },
  ])
  const edgeHandles = Object.fromEntries(
    graph.edges.map((item) => [
      item.id,
      {
        sourceHandle:
          typeof item.freeflow?.sourceHandle === 'string'
            ? item.freeflow.sourceHandle
            : null,
        targetHandle:
          typeof item.freeflow?.targetHandle === 'string'
            ? item.freeflow.targetHandle
            : null,
      },
    ]),
  )
  return (
    <div className="stacked-demo edge-drop-example">
      <div className="example-action">
        <p>Release a connection over empty space to create its destination.</p>
      </div>
      <DemoCanvas
        graph={graph}
        onChange={setGraph}
        selection={selection}
        onSelect={setSelection}
        viewport={viewport}
        onViewportChange={setViewport}
        panOnDrag
        handles={handles}
        customHandleNodeIds={graph.nodes.map((item) => item.id)}
        renderNode={(item) => (
          <>
            <ConnectorButton
              type="button"
              className="flow-handle flow-handle--target"
              aria-label={`Connect to ${item.label}`}
              data-flow-handle=""
              data-node-id={item.id}
              data-handle-id="input"
              data-handle-type="target"
              data-handle-position="left"
            />
            <strong>{item.label}</strong>
            <ConnectorButton
              type="button"
              className="flow-handle flow-handle--source"
              style={{ top: '25%' }}
              aria-label={`Connect from ${item.label}`}
              data-flow-handle=""
              data-node-id={item.id}
              data-handle-id="output"
              data-handle-type="source"
              data-handle-position="right"
            />
          </>
        )}
        edgeHandles={edgeHandles}
        onConnectStart={(_, nodeId, handleId) => {
          start.current = { nodeId, handleId }
        }}
        onHandleConnect={(connection) => {
          const item = edge(
            'edge-' + crypto.randomUUID(),
            connection.source,
            connection.target,
          )
          setGraph((current) => ({
            ...current,
            edges: [
              ...current.edges,
              {
                ...item,
                freeflow: {
                  sourceHandle: connection.sourceHandle,
                  targetHandle: connection.targetHandle,
                },
              },
            ],
          }))
        }}
        onConnectEnd={(event, connection) => {
          const from = start.current
          start.current = null
          if (
            !from ||
            connection ||
            event.type !== 'pointerup' ||
            document.elementFromPoint(event.clientX, event.clientY) !==
              event.currentTarget
          )
            return
          const bounds = event.currentTarget.getBoundingClientRect()
          const scale = diagramScale(event.currentTarget)
          const x =
            ((event.clientX - bounds.left) / scale - viewport.x) / viewport.zoom
          const y =
            ((event.clientY - bounds.top) / scale - viewport.y) / viewport.zoom
          const index = nextDrop.current++
          const id = `drop-${index}`
          setGraph((current) => {
            return {
              nodes: [
                ...current.nodes,
                node(id, `Created on drop ${index}`, x, y, colors.mint),
              ],
              edges: [
                ...current.edges,
                {
                  ...edge(`edge-${from.nodeId}-${id}`, from.nodeId, id),
                  freeflow: {
                    sourceHandle: from.handleId,
                    targetHandle: 'input',
                  },
                },
              ],
            }
          })
        }}
      />
    </div>
  )
}

const deleteStart: Graph = {
  nodes: [
    node('brief', 'Brief', 40, 150, colors.violet),
    node('draft', 'Draft', 270, 150, colors.blue),
    node('review', 'Review', 500, 150, colors.amber),
    node('publish', 'Publish', 730, 150, colors.mint),
  ],
  edges: [
    edge('brief-draft', 'brief', 'draft'),
    edge('draft-review', 'draft', 'review'),
    edge('review-publish', 'review', 'publish'),
  ],
}

export function DeleteMiddleExample() {
  const [graph, setGraph] = useState(deleteStart)
  const [selection, setSelection] = useState<string[]>(['draft'])
  const removeAndReconnect = () => {
    const id = selection[0]
    if (!id) return
    const incoming = graph.edges.filter((item) => item.target === id)
    const outgoing = graph.edges.filter((item) => item.source === id)
    const bridges = incoming.flatMap((before) =>
      outgoing.map((after) =>
        edge(
          `bridge-${before.source}-${after.target}`,
          before.source,
          after.target,
          'reconnected',
        ),
      ),
    )
    setGraph({
      nodes: graph.nodes.filter((item) => item.id !== id),
      edges: [
        ...graph.edges.filter(
          (item) => item.source !== id && item.target !== id,
        ),
        ...bridges,
      ],
    })
    setSelection([])
  }
  return (
    <div className="stacked-demo">
      <div className="example-action">
        <p>
          Select a middle node. Its incoming and outgoing paths are preserved
          when removed.
        </p>
        <button
          type="button"
          disabled={!selection.length}
          onClick={removeAndReconnect}
        >
          Delete and reconnect
        </button>
      </div>
      <DemoCanvas
        graph={graph}
        onChange={setGraph}
        selection={selection}
        onSelect={setSelection}
      />
    </div>
  )
}

const zoomGraph: Graph = {
  nodes: [
    node('portfolio', 'Portfolio', 160, 100, colors.violet),
    node('project-a', 'Project Atlas', 430, 30, colors.blue),
    node('project-b', 'Project Grove', 430, 220, colors.mint),
  ],
  edges: [
    edge('p-a', 'portfolio', 'project-a'),
    edge('p-b', 'portfolio', 'project-b'),
  ],
}

export function ContextualZoomExample() {
  const [viewport, setViewport] = useState({ x: 70, y: 80, zoom: 0.7 })
  const { zoom } = viewport
  const [detail, setDetail] = useState<string | null>(null)
  const [graph, setGraph] = useState(zoomGraph)
  const [selection, setSelection] = useState<string[]>([])

  return (
    <div className="stacked-demo">
      <label className="inline-control">
        Semantic zoom{' '}
        <input
          aria-label="Semantic zoom"
          type="range"
          min="0.35"
          max="1.8"
          step="0.05"
          value={zoom}
          onChange={(event) =>
            setViewport((old) => ({ ...old, zoom: Number(event.target.value) }))
          }
        />
        <strong>{Math.round(zoom * 100)}%</strong>
      </label>
      {detail && (
        <section aria-label="Node details">
          <strong>{graph.nodes.find((n) => n.id === detail)?.label}</strong>
          <p>
            {
              graph.edges.filter(
                (e) => e.source === detail || e.target === detail,
              ).length
            }{' '}
            connections
          </p>
          <button onClick={() => setDetail(null)}>Close details</button>
        </section>
      )}
      <DemoCanvas
        graph={graph}
        onChange={setGraph}
        selection={selection}
        onSelect={setSelection}
        viewport={viewport}
        onViewportChange={setViewport}
        renderNode={(item) => (
          <div className="zoom-node">
            <strong>
              {zoom < 0.65 ? item.label.split(' ')[0] : item.label}
            </strong>
            {zoom >= 0.9 && (
              <>
                <span>Owner · Product team</span>
                <span>Health · On track</span>
              </>
            )}
            {zoom >= 1.35 && (
              <button type="button" onClick={() => setDetail(item.id)}>
                Open details
              </button>
            )}
          </div>
        )}
      />
    </div>
  )
}

export function StylingExample() {
  const [accent, setAccent] = useState('#6957d5')
  const [radius, setRadius] = useState(18)
  const [shadow, setShadow] = useState(true)
  const [graph, setGraph] = useState<Graph>({
    nodes: [
      node('design', 'Design tokens', 100, 100),
      node('components', 'Components', 390, 100),
      node('product', 'Product UI', 680, 100),
    ],
    edges: [
      edge('d-c', 'design', 'components'),
      edge('c-p', 'components', 'product'),
    ],
  })
  const [selection, setSelection] = useState<string[]>([])
  return (
    <div className="stacked-demo">
      <div className="style-controls">
        <label>
          Accent{' '}
          <input
            aria-label="Accent color"
            type="color"
            value={accent}
            onChange={(event) => setAccent(event.target.value)}
          />
        </label>
        <label>
          Corner radius{' '}
          <input
            aria-label="Corner radius"
            type="range"
            min="0"
            max="30"
            value={radius}
            onChange={(event) => setRadius(Number(event.target.value))}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={shadow}
            onChange={(event) => setShadow(event.target.checked)}
          />{' '}
          Soft shadow
        </label>
      </div>
      <DemoCanvas
        graph={graph}
        onChange={setGraph}
        selection={selection}
        onSelect={setSelection}
        renderNode={(item) => (
          <div
            className="styled-node"
            style={{
              borderColor: accent,
              borderRadius: radius,
              boxShadow: shadow ? `0 14px 35px ${accent}33` : 'none',
            }}
          >
            <span style={{ background: accent }} />{' '}
            <strong>{item.label}</strong>
            <small>Reusable system layer</small>
          </div>
        )}
      />
    </div>
  )
}

export function TestingExample() {
  const [graph, setGraph] = useState<Graph>({
    nodes: [
      node('trigger', 'Webhook trigger', 60, 80, colors.violet),
      node('transform', 'Transform payload', 340, 80, colors.blue),
      node('notify', 'Send notification', 620, 80, colors.mint),
    ],
    edges: [
      edge('trigger-transform', 'trigger', 'transform'),
      edge('transform-notify', 'transform', 'notify'),
    ],
  })
  const [selection, setSelection] = useState<string[]>([])
  const [results, setResults] = useState<string[]>([])
  const run = () => {
    const ids = new Set(graph.nodes.map((item) => item.id))
    setResults([
      ids.size === graph.nodes.length
        ? 'Unique node IDs'
        : 'Duplicate IDs found',
      graph.edges.every((item) => ids.has(item.source) && ids.has(item.target))
        ? 'All connections resolve'
        : 'Broken connection found',
      graph.nodes.every((item) => item.label.trim().length > 0)
        ? 'Accessible labels present'
        : 'Missing accessible label',
      graph.nodes.every((item) => item.width >= 44 && item.height >= 44)
        ? 'Touch targets pass'
        : 'Touch target too small',
    ])
  }
  return (
    <div className="stacked-demo">
      <div className="test-runner">
        <button type="button" onClick={run}>
          Run graph checks
        </button>
        <span>
          {results.length
            ? `${results.filter((result) => !result.includes('found') && !result.includes('Missing') && !result.includes('small')).length}/${results.length} passed`
            : 'Ready to test'}
        </span>
        {results.length > 0 && (
          <ul>
            {results.map((result) => (
              <li key={result}>{result}</li>
            ))}
          </ul>
        )}
      </div>
      <DemoCanvas
        graph={graph}
        onChange={setGraph}
        selection={selection}
        onSelect={setSelection}
      />
    </div>
  )
}
