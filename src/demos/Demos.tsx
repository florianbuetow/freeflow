import { examples, type ExampleId } from './definitions'
import { useContext } from 'react'
import { SharedDiagram, diagramScale } from '../freeflow/canvas/sharedDiagram'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import Canvas, {
  type CanvasEdgeGeometry,
  type CanvasHandle,
  type Viewport,
} from '../freeflow/canvas/Canvas'
import { mergeBranchEdit } from '../editor/branches'
import { Collaboration } from '../collaboration/Collaboration'
import { ServerImagePreview } from './ServerImagePreview'
import { ShapesDemo } from './ShapesDemo'
import { HelperLinesDemo } from './HelperLinesDemo'
import { RoutedPortsDemo } from './RoutedPortsDemo'
import { DynamicGroupingDemo, SelectionGroupingDemo } from './GroupingDemo'
import { DynamicLayoutDemo } from './DynamicLayoutDemo'
import {
  editableEdgeGeometry,
  editableRoutes,
  type EditableRoute,
} from './editableEdgeGeometry'
import {
  copySubgraph,
  createEdge,
  createNode,
  deleteElements,
  pasteSubgraph,
  type FlowEdge,
  type FlowNode,
  type Graph,
  type Point,
} from '../freeflow/canvas/model'
import { useAnimatedLayout } from '../editor/useAnimatedLayout'
import {
  addTreeChild,
  verticalTreeHandles,
  visibleTree,
} from './graphAlgorithms'
import {
  layoutWithD3Force,
  layoutWithDagre,
  layoutWithEngine,
  type EngineLayoutOptions,
  type LayoutDirection,
  type LayoutEngine,
} from '../layout/engines'
import './demos.css'

const baseGraph: Graph = {
  nodes: [
    {
      id: 'start',
      label: 'Start',
      kind: 'trigger',
      x: 40,
      y: 180,
      width: 144,
      height: 68,
      color: '#9c76ce',
    },
    {
      id: 'review',
      label: 'Review',
      kind: 'process',
      x: 290,
      y: 80,
      width: 144,
      height: 68,
      color: '#5785bd',
    },
    {
      id: 'build',
      label: 'Build',
      kind: 'process',
      x: 290,
      y: 280,
      width: 144,
      height: 68,
      color: '#5785bd',
    },
    {
      id: 'release',
      label: 'Release',
      kind: 'output',
      x: 560,
      y: 180,
      width: 144,
      height: 68,
      color: '#548d73',
    },
  ],
  edges: [
    {
      id: 'start-review',
      source: 'start',
      target: 'review',
      label: '',
      type: 'step',
    },
    {
      id: 'start-build',
      source: 'start',
      target: 'build',
      label: '',
      type: 'step',
    },
    {
      id: 'review-release',
      source: 'review',
      target: 'release',
      label: '',
      type: 'step',
    },
    {
      id: 'build-release',
      source: 'build',
      target: 'release',
      label: '',
      type: 'step',
    },
  ],
}

const treeGraph: Graph = {
  nodes: [
    {
      id: 'root',
      label: 'Root',
      kind: 'trigger',
      x: 40,
      y: 180,
      width: 204,
      height: 74,
      color: '#9c76ce',
    },
    {
      id: 'discovery',
      label: 'Discovery',
      kind: 'process',
      x: 280,
      y: 70,
      width: 204,
      height: 74,
      color: '#5785bd',
    },
    {
      id: 'delivery',
      label: 'Delivery',
      kind: 'process',
      x: 280,
      y: 280,
      width: 204,
      height: 74,
      color: '#5785bd',
    },
    {
      id: 'research',
      label: 'Research',
      kind: 'process',
      x: 520,
      y: 30,
      width: 204,
      height: 74,
      color: '#d7f4ef',
    },
    {
      id: 'build',
      label: 'Build',
      kind: 'process',
      x: 520,
      y: 160,
      width: 204,
      height: 74,
      color: '#d7f4ef',
    },
    {
      id: 'release',
      label: 'Release',
      kind: 'output',
      x: 760,
      y: 160,
      width: 204,
      height: 74,
      color: '#548d73',
    },
  ],
  edges: [
    {
      id: 'root-discovery',
      source: 'root',
      target: 'discovery',
      label: '',
      type: 'step',
    },
    {
      id: 'root-delivery',
      source: 'root',
      target: 'delivery',
      label: '',
      type: 'step',
    },
    {
      id: 'discovery-research',
      source: 'discovery',
      target: 'research',
      label: '',
      type: 'step',
    },
    {
      id: 'discovery-build',
      source: 'discovery',
      target: 'build',
      label: '',
      type: 'step',
    },
    {
      id: 'delivery-build',
      source: 'delivery',
      target: 'build',
      label: '',
      type: 'step',
    },
    {
      id: 'build-release',
      source: 'build',
      target: 'release',
      label: '',
      type: 'step',
    },
  ],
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

function GraphStage({
  graph,
  handles,
  fitViewNodes,
  onChange,
  selection,
  onSelect,
  tool = 'select',
  snap = false,
  renderNode,
  renderEdge,
  onNodeDragStart,
  onNodeDrag,
  onNodeDragStop,
  onPaletteDrop,
  onPaneCreate,
  onPaneClick,
  onPaneMouseMove,
  onNodeClick,
  draggable,
  className,
}: {
  graph: Graph
  handles?: CanvasHandle[]
  fitViewNodes?: FlowNode[]
  onChange: (graph: Graph) => void
  selection: string[]
  onSelect: (ids: string[]) => void
  tool?: 'select' | 'draw' | 'erase'
  snap?: boolean
  renderNode?: (node: FlowNode) => ReactNode
  renderEdge?: (edge: FlowEdge, geometry: CanvasEdgeGeometry) => ReactNode
  onNodeDragStart?: (node: FlowNode) => void
  onNodeDrag?: (node: FlowNode) => void
  onNodeDragStop?: (node: FlowNode) => void
  onPaletteDrop?: (kind: string, x: number, y: number) => void
  onPaneCreate?: (point: Point) => void
  onPaneClick?: (point: Point) => void
  onPaneMouseMove?: (point: Point) => void
  onNodeClick?: (node: FlowNode) => void
  draggable?: boolean
  className?: string
}) {
  const stage = useRef<HTMLDivElement>(null)
  const getViewport = useRef<() => Viewport>(null)
  const press = useRef<{ target: Element; x: number; y: number } | null>(null)
  const graphPoint = (event: ReactMouseEvent) => {
    if (!stage.current || !getViewport.current)
      throw new Error('Graph viewport is unavailable')
    const bounds = stage.current.getBoundingClientRect()
    const scale = diagramScale(stage.current)
    const { x, y, zoom } = getViewport.current()
    return {
      x: ((event.clientX - bounds.left) / scale - x) / zoom,
      y: ((event.clientY - bounds.top) / scale - y) / zoom,
    }
  }
  const createAtPointer = (event: ReactMouseEvent) =>
    onPaneCreate?.(graphPoint(event))
  const handlesClick = Boolean(onPaneClick || onNodeClick)
  const dispatchClick = (event: ReactMouseEvent) => {
    // Canvas captures node drags on the pane, which can retarget the click.
    const target = event.detail === 0 ? event.target : press.current?.target
    press.current = null
    if (!(target instanceof Element)) return
    if (target.closest('[data-graph-hit]')) {
      onPaneClick?.(graphPoint(event))
      return
    }
    if (!onNodeClick || target.closest('button:not(.flow-node__body)')) return
    const nodeId =
      target.closest<HTMLElement>('[data-canvas-node]')?.dataset.canvasNode
    const node = graph.nodes.find((entry) => entry.id === nodeId)
    if (node) onNodeClick(node)
  }
  return (
    <div
      ref={stage}
      className={`graph-stage ${className ?? ''}`}
      onPointerDownCapture={
        handlesClick
          ? (event) => {
              press.current =
                event.button === 0 && event.target instanceof Element
                  ? { target: event.target, x: event.clientX, y: event.clientY }
                  : null
            }
          : undefined
      }
      onPointerMoveCapture={
        handlesClick
          ? (event) => {
              if (
                press.current &&
                Math.hypot(
                  event.clientX - press.current.x,
                  event.clientY - press.current.y,
                ) > 3
              )
                press.current = null
            }
          : undefined
      }
      onPointerCancelCapture={
        handlesClick
          ? () => {
              press.current = null
            }
          : undefined
      }
      onClickCapture={handlesClick ? dispatchClick : undefined}
    >
      <Canvas
        graph={graph}
        handles={handles}
        fitViewNodes={fitViewNodes}
        onChange={onChange}
        selection={selection}
        onSelect={onSelect}
        tool={tool}
        panOnDrag={tool === 'select'}
        selectionOnDrag={false}
        snap={snap}
        isNodeDraggable={draggable === undefined ? undefined : () => draggable}
        renderNode={renderNode}
        renderEdge={renderEdge}
        onCanvasReady={(api) => {
          getViewport.current = api.getViewport
        }}
        onNodeDragStart={(_, node) => onNodeDragStart?.(node)}
        onNodeDrag={(_, node) => onNodeDrag?.(node)}
        onNodeDragStop={(_, node) => onNodeDragStop?.(node)}
        onPaletteDrop={onPaletteDrop}
        onPaneContextMenu={createAtPointer}
        onSelectionContextMenu={createAtPointer}
        onPaneMouseMove={(event) => onPaneMouseMove?.(graphPoint(event))}
        showMiniMap={false}
      />
    </div>
  )
}

const initiallyExpanded = ['root', 'discovery', 'delivery', 'build']
const initialTreeSpacing = { width: 220, height: 100 }

function arrangeVisibleTree(
  graph: Graph,
  expanded: Set<string>,
  spacing: typeof initialTreeSpacing,
) {
  const view = visibleTree(graph, expanded),
    arranged = layoutWithDagre(view, {
      direction: 'top-to-bottom',
      nodeGap: spacing.width,
      rankGap: spacing.height,
      origin: { x: 36, y: 52 },
    })
  return mergeBranchEdit(graph, view, arranged)
}
function TreeDemo() {
  const [expanded, setExpanded] = useState(() => new Set(initiallyExpanded)),
    [spacing, setSpacing] = useState(initialTreeSpacing),
    [graph, setGraph] = useState(() =>
      arrangeVisibleTree(cloneGraph(treeGraph), expanded, spacing),
    ),
    [selection, setSelection] = useState<string[]>([]),
    [fitViewNodes, setFitViewNodes] = useState<FlowNode[] | undefined>(),
    [error, setError] = useState('')
  const visible = useMemo(() => visibleTree(graph, expanded), [graph, expanded])
  const hasChildren = (id: string) => graph.edges.some((e) => e.source === id)
  function updateTree(
    next: Graph,
    open: Set<string>,
    nextSpacing: typeof spacing,
  ) {
    try {
      const arranged = arrangeVisibleTree(next, open, nextSpacing)
      setGraph(arranged)
      setExpanded(open)
      setSpacing(nextSpacing)
      setFitViewNodes(visibleTree(arranged, open).nodes)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cannot lay out tree')
    }
  }
  function toggle(id: string) {
    const open = new Set(expanded)
    if (open.has(id)) open.delete(id)
    else open.add(id)
    updateTree(graph, open, spacing)
  }
  function add(id: string) {
    updateTree(addTreeChild(graph, id), new Set([...expanded, id]), spacing)
  }
  function reset() {
    updateTree(
      cloneGraph(treeGraph),
      new Set(initiallyExpanded),
      initialTreeSpacing,
    )
    setSelection([])
  }
  function applyVisibleEdit(next: Graph) {
    const merged = mergeBranchEdit(graph, visible, next)
    const topology =
      next.nodes.length !== visible.nodes.length ||
      next.edges.length !== visible.edges.length ||
      next.edges.some(
        (e, i) =>
          e.source !== visible.edges[i].source ||
          e.target !== visible.edges[i].target,
      )
    if (topology)
      updateTree(
        merged,
        new Set([...expanded, ...next.edges.map((e) => e.source)]),
        spacing,
      )
    else setGraph(merged)
  }
  return (
    <section className="graph-demo" aria-label="Collapsible Tree Branches demo">
      <div className="graph-demo__toolbar">
        <p>
          Toggle any node with descendants, then add a child and let the
          hierarchy relayout.
        </p>
        {error && <p role="alert">{error}</p>}
        <button type="button" onClick={reset}>
          Reset tree
        </button>
      </div>
      <div className="graph-demo__controls graph-tree-spacing">
        {(['width', 'height'] as const).map((dimension) => (
          <label key={dimension}>
            Tree {dimension}
            <input
              type="number"
              min="0"
              value={spacing[dimension]}
              onChange={(event) => {
                const value = event.currentTarget.valueAsNumber
                if (Number.isFinite(value) && value >= 0)
                  updateTree(graph, expanded, {
                    ...spacing,
                    [dimension]: value,
                  })
              }}
            />
          </label>
        ))}
      </div>
      <GraphStage
        graph={visible}
        handles={verticalTreeHandles(visible.nodes)}
        fitViewNodes={fitViewNodes}
        onChange={applyVisibleEdit}
        selection={selection}
        onSelect={setSelection}
        className="graph-stage--animated"
        renderNode={(node) => (
          <div className="graph-tree-node">
            <strong>{node.label}</strong>
            <div>
              {hasChildren(node.id) && (
                <button type="button" onClick={() => toggle(node.id)}>
                  {expanded.has(node.id) ? 'Fold branch' : 'Open branch'}
                </button>
              )}
              <button type="button" onClick={() => add(node.id)}>
                Add child
              </button>
            </div>
          </div>
        )}
        renderEdge={(_, geometry) => (
          <path
            className="graph-edge"
            d={geometry.path}
            markerEnd={`url(#${geometry.markerId})`}
          />
        )}
      />
    </section>
  )
}

function autoLayoutSeed(): Graph {
  const stages = ['Intake', 'Design', 'Prototype', 'Review', 'Publish']
  return {
    nodes: stages.map((label, index) => ({
      ...baseGraph.nodes[index === 0 ? 0 : index === 4 ? 3 : 1],
      id: label.toLowerCase(),
      label,
      width: 164,
      height: 68,
    })),
    edges: [
      ['intake', 'design'],
      ['design', 'prototype'],
      ['design', 'review'],
      ['review', 'publish'],
    ].map(([source, target]) => ({
      id: source + '-' + target,
      source,
      target,
      type: 'step',
      label: '',
    })),
  }
}

const engineLabels = { dagre: 'Dagre', hierarchy: 'D3 Hierarchy', elk: 'ELK' }

function AutoLayoutDemo() {
  const [initial] = useState(() => ({
    engine: 'dagre' as LayoutEngine,
    direction: 'top-to-bottom' as LayoutDirection,
    nodeGap: 50,
    rankGap: 50,
    origin: { x: 0, y: 0 },
  }))
  const [options, setOptions] = useState(initial),
    { engine, direction, nodeGap, rankGap } = options
  const [graph, setGraph] = useState(autoLayoutSeed)
  const [fitViewNodes, setFitViewNodes] = useState<FlowNode[] | undefined>()
  const { frame, animate } = useAnimatedLayout()
  const current = frame?.target === graph ? frame.graph : graph
  const graphRef = useRef(graph)
  const [selection, setSelection] = useState<string[]>([])
  const [status, setStatus] = useState(
    `Arranging with ${engineLabels[initial.engine]}`,
  )
  const request = useRef(0)
  const arrange = async (
    patch: Partial<EngineLayoutOptions> = {},
    next: Graph = graphRef.current,
  ) => {
    const value = { ...options, ...patch }
    setOptions(value)
    const id = ++request.current
    setStatus(`Arranging with ${engineLabels[value.engine]}`)
    try {
      const result = await layoutWithEngine(next, value)
      if (id !== request.current) return
      animate(current, result)
      graphRef.current = result
      setGraph(result)
      setFitViewNodes(result.nodes)
      setStatus(`Arranged with ${engineLabels[value.engine]}`)
    } catch (error) {
      if (id !== request.current) return
      setStatus(error instanceof Error ? error.message : 'Layout failed')
    }
  }
  useEffect(() => {
    const id = ++request.current
    void layoutWithEngine(autoLayoutSeed(), initial).then(
      (result) => {
        if (id !== request.current) return
        graphRef.current = result
        setGraph(result)
        setFitViewNodes(result.nodes)
        setStatus(`Arranged with ${engineLabels[initial.engine]}`)
      },
      (error: unknown) => {
        if (id !== request.current) return
        setStatus(error instanceof Error ? error.message : 'Layout failed')
      },
    )
    return () => {
      request.current += 1
    }
  }, [initial])
  function addRoot() {
    const n = {
      ...baseGraph.nodes[0],
      width: 164,
      height: 68,
      label: 'Intake ' + (graphRef.current.nodes.length + 1),
      id: crypto.randomUUID(),
    }
    void arrange(
      {},
      { ...graphRef.current, nodes: [...graphRef.current.nodes, n] },
    )
    setSelection([n.id])
  }
  return (
    <section className="graph-demo" aria-label="One-Click Auto Arrange demo">
      <div className="graph-demo__controls">
        <label>
          algorithm
          <select
            value={engine}
            onChange={(event) =>
              void arrange({ engine: event.target.value as LayoutEngine })
            }
          >
            <option value="dagre">dagre</option>
            <option value="hierarchy">d3-hierarchy</option>
            <option value="elk">elk</option>
          </select>
        </label>
        <label>
          direction
          <select
            value={direction}
            onChange={(event) =>
              void arrange({ direction: event.target.value as LayoutDirection })
            }
          >
            <option value="left-to-right">right</option>
            <option value="top-to-bottom">down</option>
            <option value="bottom-to-top">up</option>
            <option value="right-to-left">left</option>
          </select>
        </label>
        <label>
          spacing X
          <input
            aria-label="Node gap"
            type="number"
            min="0"
            value={nodeGap}
            onChange={(e) => {
              if (
                Number.isFinite(e.target.valueAsNumber) &&
                e.target.valueAsNumber >= 0
              )
                void arrange({ nodeGap: e.target.valueAsNumber })
            }}
          />
        </label>
        <label>
          Y
          <input
            aria-label="Rank gap"
            type="number"
            min="0"
            value={rankGap}
            onChange={(e) => {
              if (
                Number.isFinite(e.target.valueAsNumber) &&
                e.target.valueAsNumber >= 0
              )
                void arrange({ rankGap: e.target.valueAsNumber })
            }}
          />
        </label>
        <button type="button" onClick={() => void arrange()}>
          Apply layout
        </button>
        <output aria-live="polite">{status}</output>
        <button type="button" onClick={addRoot}>
          add root node
        </button>
      </div>
      <GraphStage
        graph={current}
        fitViewNodes={fitViewNodes}
        onChange={(next) => {
          graphRef.current = next
          setGraph(next)
        }}
        selection={selection}
        onSelect={setSelection}
        draggable={false}
      />
    </section>
  )
}

const forceGraph: Graph = {
  nodes: [
    { ...baseGraph.nodes[0], x: 328, y: 198 },
    { ...baseGraph.nodes[1], x: 126, y: 40 },
    { ...baseGraph.nodes[2], x: 522, y: 42 },
    { ...baseGraph.nodes[3], x: 530, y: 355 },
    {
      ...baseGraph.nodes[2],
      id: 'validate',
      label: 'Validate',
      x: 124,
      y: 350,
    },
  ],
  edges: ['review', 'build', 'release', 'validate'].map((target) => ({
    id: `start-${target}`,
    source: 'start',
    target,
    label: '',
    type: 'straight',
  })),
}

function ForceLayoutDemo() {
  const [graph, setGraph] = useState(() => cloneGraph(forceGraph))
  const [fitViewNodes, setFitViewNodes] = useState<FlowNode[] | undefined>()
  const [selection, setSelection] = useState<string[]>([])
  const [strength, setStrength] = useState(-1000)
  const [distance, setDistance] = useState(150)
  const [running, setRunning] = useState(false)
  const [pinned, setPinned] = useState<Set<string>>(() => new Set())
  const ticks = useRef(0)
  useEffect(() => {
    if (!running) return
    const interval = window.setInterval(() => {
      ticks.current += 1
      setGraph((current) => {
        const next = layoutWithD3Force(current, {
          strength: -strength,
          distance,
          ticks: 1,
          pinnedNodeIds: pinned,
        })
        if (ticks.current >= 180) {
          setFitViewNodes(next.nodes)
          setRunning(false)
        }
        return next
      })
    }, 32)
    return () => window.clearInterval(interval)
  }, [distance, pinned, running, strength])
  const simulate = (ticks: number) => {
    setGraph((current) => {
      const next = layoutWithD3Force(current, {
        strength: -strength,
        distance,
        ticks,
        pinnedNodeIds: pinned,
      })
      setFitViewNodes(next.nodes)
      return next
    })
  }
  const updateForces = (nextStrength: number, nextDistance: number) => {
    setStrength(nextStrength)
    setDistance(nextDistance)
    setGraph((current) =>
      layoutWithD3Force(current, {
        strength: -nextStrength,
        distance: nextDistance,
        ticks: 18,
        pinnedNodeIds: pinned,
      }),
    )
  }
  const addNode = (point: Point, source?: FlowNode) => {
    setGraph((current) => {
      const { graph: withNode, node } = createNode(current, {
        ...point,
        label: 'New node',
        kind: 'process',
        width: 144,
        height: 68,
        color: '#5785bd',
      })
      if (!source) return withNode
      const { graph: withEdge } = createEdge(withNode, {
        source: source.id,
        target: node.id,
        label: '',
        type: 'straight',
      })
      return layoutWithD3Force(withEdge, {
        strength: -strength,
        distance,
        ticks: 18,
        pinnedNodeIds: pinned,
      })
    })
  }
  return (
    <section className="graph-demo" aria-label="Physics Force Simulation demo">
      <div className="graph-demo__toolbar">
        <p>
          Build a network by clicking a task to attach a child. Click empty
          space for a separate task.
        </p>
      </div>
      <div className="graph-demo__controls">
        <label>
          Strength {strength}
          <input
            aria-label="Strength"
            type="range"
            min="-2000"
            max="0"
            step="10"
            value={strength}
            onChange={(event) =>
              updateForces(event.target.valueAsNumber, distance)
            }
          />
        </label>
        <label>
          Distance {distance}
          <input
            aria-label="Distance"
            type="range"
            min="0"
            max="1000"
            step="10"
            value={distance}
            onChange={(event) =>
              updateForces(strength, event.target.valueAsNumber)
            }
          />
        </label>
        <button type="button" onClick={() => simulate(1)}>
          Step simulation
        </button>
        <button type="button" onClick={() => simulate(18)}>
          Relax graph
        </button>
        <button
          type="button"
          onClick={() => {
            ticks.current = 0
            setRunning(!running)
          }}
        >
          {running ? 'Pause simulation' : 'Resume simulation'}
        </button>
        <button type="button" onClick={() => setPinned(new Set())}>
          Unpin all
        </button>
      </div>
      <GraphStage
        graph={graph}
        fitViewNodes={fitViewNodes}
        onChange={setGraph}
        selection={selection}
        onSelect={setSelection}
        className="graph-stage--animated"
        onPaneClick={addNode}
        onNodeClick={(node) =>
          addNode({ x: node.x + 60, y: node.y + 60 }, node)
        }
        onNodeDragStart={(node) =>
          setPinned((current) => new Set([...current, node.id]))
        }
        onNodeDragStop={(node) =>
          setPinned((current) => {
            const next = new Set(current)
            next.delete(node.id)
            return next
          })
        }
      />
    </section>
  )
}

const initialEditableRoutes: Record<string, EditableRoute> = {
  'start-review': 'linear',
  'build-release': 'step',
  'curve-a': 'catmull',
  'curve-b': 'bezier',
}
function editableFixture(): Graph {
  const graph = cloneGraph(baseGraph)
  const nodes = [
    ...graph.nodes.slice(0, 2),
    { ...graph.nodes[2], x: 40, y: 295 },
    { ...graph.nodes[3], x: 440, y: 295 },
    ...(['catmull', 'bezier'] as const).flatMap((route, index) => {
      const y = 440 + index * 136
      return [
        {
          ...graph.nodes[0],
          id: route + '-from',
          label: editableRoutes[route],
          x: 40,
          y,
        },
        {
          ...graph.nodes[1],
          id: route + '-to',
          label: 'Destination',
          x: 440,
          y,
        },
      ]
    }),
  ]
  const edges: Graph['edges'] = [
    {
      ...graph.edges[0],
      points: [
        { x: 210, y: 190 },
        { x: 230, y: 114 },
      ],
    },
    {
      ...graph.edges[3],
      points: [
        { x: 246, y: 290 },
        { x: 348, y: 345 },
      ],
    },
    ...(['catmull', 'bezier'] as const).map((route, i) => ({
      id: i ? 'curve-b' : 'curve-a',
      source: route + '-from',
      target: route + '-to',
      label: editableRoutes[route],
      type: 'straight' as const,
      points: [
        { x: 230, y: 466 + i * 136 },
        { x: 292, y: 420 + i * 136 },
        { x: 356, y: 490 + i * 136 },
      ],
    })),
  ]
  return { nodes, edges }
}
function EditableEdgeDemo() {
  const [graph, change] = useState<Graph>(editableFixture)
  const [selection, select] = useState<string[]>([baseGraph.edges[0].id])
  const [routes, setRoutes] = useState<Partial<Record<string, EditableRoute>>>(
    initialEditableRoutes,
  )
  const [selectedPointIndex, setSelectedPointIndex] = useState(0)
  const selectedEdge = graph.edges.find((edge) => selection.includes(edge.id))
  const points = selectedEdge?.points ?? []
  const pointIndex = Math.min(selectedPointIndex, points.length - 1)
  const selectedPoint = points[pointIndex]
  const updatePoints = (
    edgeId: string,
    update: (points: Point[]) => Point[],
  ) => {
    change((current) => ({
      ...current,
      edges: current.edges.map((edge) =>
        edge.id === edgeId
          ? { ...edge, points: update(edge.points ?? []) }
          : edge,
      ),
    }))
  }
  const insertPoint = (edgeId: string, index: number, point: Point) => {
    updatePoints(edgeId, (current) => [
      ...current.slice(0, index),
      point,
      ...current.slice(index),
    ])
    setSelectedPointIndex(index)
  }
  const removePoint = () => {
    if (!selectedEdge || !selectedPoint) return
    updatePoints(selectedEdge.id, (current) =>
      current.filter((_, index) => index !== pointIndex),
    )
    setSelectedPointIndex(Math.max(0, Math.min(pointIndex, points.length - 2)))
  }
  const deletePoint = (event: ReactKeyboardEvent) => {
    if (event.key !== 'Delete') return
    event.preventDefault()
    removePoint()
  }
  return (
    <section className="graph-demo" aria-label="Waypoint Edge Editing demo">
      <div className="graph-demo__toolbar">
        <p>
          Hold Space and drag between handles to draw a freeform connection.
          Select an edge to insert, move, or remove its control points.
        </p>
        {selectedEdge && (
          <label>
            Edge routing{' '}
            <select
              value={routes[selectedEdge.id] ?? 'linear'}
              onChange={(event) => {
                const mode = event.target.value as EditableRoute
                setRoutes((current) => ({
                  ...current,
                  [selectedEdge.id]: mode,
                }))
              }}
            >
              {Object.entries(editableRoutes).map(([mode, label]) => (
                <option key={mode} value={mode}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        {selectedPoint && (
          <>
            <label>
              Control point{' '}
              <select
                value={pointIndex}
                onChange={(event) =>
                  setSelectedPointIndex(Number(event.target.value))
                }
                onKeyDown={deletePoint}
              >
                {points.map((_, index) => (
                  <option key={index} value={index}>
                    Point {index + 1}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={removePoint} onKeyDown={deletePoint}>
              Remove point
            </button>
          </>
        )}
        <output>
          {graph.edges.length}{' '}
          {graph.edges.length === 1 ? 'connection' : 'connections'}
        </output>
      </div>
      <div className="graph-stage">
        <Canvas
          graph={graph}
          onChange={change}
          selection={selection}
          onSelect={(ids) => {
            select(ids)
            setSelectedPointIndex(0)
          }}
          onControlPointSelect={(edgeId, index) => {
            select([edgeId])
            setSelectedPointIndex(index)
          }}
          onControlPointRemove={(edgeId, index) => {
            updatePoints(edgeId, (current) =>
              current.filter((_, itemIndex) => itemIndex !== index),
            )
            setSelectedPointIndex((current) => Math.max(0, current - 1))
          }}
          tool="select"
          panOnDrag
          selectionOnDrag={false}
          snap={false}
          freehandEdges
          resolveEdgeGeometry={(edge, geometry) => ({
            ...geometry,
            path: editableEdgeGeometry(
              geometry,
              edge.points ?? [],
              routes[edge.id] ?? 'linear',
            ).path,
          })}
          renderEdge={(edge, geometry) => {
            const insertionPoints = selection.includes(edge.id)
              ? editableEdgeGeometry(
                  geometry,
                  edge.points ?? [],
                  routes[edge.id] ?? 'linear',
                ).insertionPoints
              : []
            return (
              <>
                <path
                  className="flow-edge freeflow__edge-path"
                  d={geometry.path}
                  markerEnd={`url(#${geometry.markerId})`}
                />
                {selectedEdge?.id === edge.id && selectedPoint && (
                  <circle
                    className="graph-editable-edge__selected-point"
                    cx={selectedPoint.x}
                    cy={selectedPoint.y}
                    r="8"
                    aria-hidden="true"
                  />
                )}
                {insertionPoints.map((point, index) => {
                  return (
                    <foreignObject
                      key={index}
                      x={point.x - 8}
                      y={point.y - 8}
                      width="16"
                      height="16"
                    >
                      <button
                        className="graph-editable-edge__insert"
                        type="button"
                        aria-label={`Insert control point ${index + 1}`}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => insertPoint(edge.id, index, point)}
                      >
                        +
                      </button>
                    </foreignObject>
                  )
                })}
              </>
            )
          }}
        />
      </div>
    </section>
  )
}

const animationNodes: FlowNode[] = [
  { ...baseGraph.nodes[0], id: 'record', label: 'Record', x: 310, y: 0 },
  { ...baseGraph.nodes[1], id: 'mix', label: 'Mix', x: 110, y: 150 },
  {
    ...baseGraph.nodes[2],
    id: 'transcribe',
    label: 'Transcribe',
    x: 515,
    y: 150,
  },
  { ...baseGraph.nodes[3], id: 'episode', label: 'Episode', x: 25, y: 315 },
  { ...baseGraph.nodes[3], id: 'captions', label: 'Captions', x: 445, y: 315 },
]
const animationEdges: FlowEdge[] = [
  ['record', 'mix'],
  ['record', 'transcribe'],
  ['mix', 'episode'],
  ['transcribe', 'captions'],
  ['captions', 'episode'],
].map(([source, target]) => ({
  id: source + '-' + target,
  source,
  target,
  label: '',
  type: 'bezier',
}))

const animationPresets = [
  {
    id: 'vertical',
    label: 'Vertical',
    nodes: () => animationNodes,
  },
  {
    id: 'horizontal',
    label: 'Horizontal',
    nodes: () =>
      animationNodes.map((node) => ({
        ...node,
        x: node.y * 1.65,
        y: node.x * 0.8,
      })),
  },
  {
    id: 'circle',
    label: 'Circle',
    nodes: () =>
      animationNodes.map((node, index) => {
        const angle =
          (index / animationNodes.length) * Math.PI * 2 - Math.PI / 2
        return {
          ...node,
          x: Math.round(320 + Math.cos(angle) * 240),
          y: Math.round(220 + Math.sin(angle) * 180),
        }
      }),
  },
  {
    id: 'grid',
    label: 'Grid',
    nodes: () =>
      animationNodes.map((node, index) => ({
        ...node,
        x: (index % 3) * 260,
        y: Math.floor(index / 3) * 160,
      })),
  },
  {
    id: 'diagonal',
    label: 'Diagonal',
    nodes: () =>
      animationNodes.map((node, index) => ({
        ...node,
        x: index * 190,
        y: index * 95,
      })),
  },
] as const

function NodePositionAnimationDemo() {
  const [presetIndex, setPresetIndex] = useState(0)
  const [graph, setGraph] = useState<Graph>({
    nodes: animationNodes,
    edges: animationEdges,
  })
  const [fitViewNodes, setFitViewNodes] = useState<FlowNode[] | undefined>()
  const { frame, animate } = useAnimatedLayout()
  const current = frame?.target === graph ? frame.graph : graph
  const applyPreset = (index: number) => {
    const nodes = animationPresets[index].nodes()
    const next = { nodes, edges: animationEdges }
    animate(current, next)
    setGraph(next)
    setFitViewNodes(nodes)
    setPresetIndex(index)
  }
  const toggle = () => applyPreset((presetIndex + 1) % animationPresets.length)
  return (
    <section className="graph-demo" aria-label="Motion Along Paths demo">
      <div className="graph-demo__toolbar">
        <button type="button" onClick={toggle}>
          Next arrangement
        </button>
        {animationPresets.map((preset, index) => (
          <button
            key={preset.id}
            type="button"
            aria-pressed={presetIndex === index}
            onClick={() => applyPreset(index)}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="graph-stage">
        <Canvas
          graph={current}
          fitViewNodes={fitViewNodes}
          fitViewMaxZoom={1.5}
          onChange={setGraph}
          selection={[]}
          onSelect={() => {}}
          tool="select"
          panOnDrag
          selectionOnDrag={false}
          snap={false}
          isNodeDraggable={() => false}
          isNodeConnectable={() => false}
          isNodeSelectable={() => false}
          showMiniMap
          renderNode={(node) => <strong>{node.label}</strong>}
        />
      </div>
    </section>
  )
}

function initialFreehandGraph(): Graph {
  const trail = { ...baseGraph.nodes[0], label: 'Trailhead', x: 30, y: 240 }
  const lookout = { ...baseGraph.nodes[1], label: 'Lookout', x: 478, y: 240 }
  return {
    nodes: [
      trail,
      lookout,
      {
        id: 'ridgeline',
        kind: 'drawing',
        label: 'Mountain ridge',
        x: 95,
        y: 50,
        width: 405,
        height: 139,
        color: '#356c63',
        stroke: [
          { x: 0, y: 1 },
          { x: 0.12, y: 0.58 },
          { x: 0.21, y: 0.34 },
          { x: 0.28, y: 0.56 },
          { x: 0.34, y: 0.73 },
          { x: 0.44, y: 0.32 },
          { x: 0.54, y: 0.03 },
          { x: 0.59, y: 0 },
          { x: 0.68, y: 0.48 },
          { x: 0.76, y: 0.67 },
          { x: 0.82, y: 0.42 },
          { x: 0.94, y: 0.81 },
          { x: 1, y: 1 },
        ],
      },
      {
        id: 'sunrise',
        kind: 'drawing',
        label: 'Morning sun',
        x: 445,
        y: 35,
        width: 74,
        height: 72,
        color: '#d88724',
        stroke: Array.from({ length: 33 }, (_, index) => {
          const angle = (index * Math.PI) / 16
          return {
            x: 0.5 + Math.cos(angle) * 0.49,
            y: 0.5 + Math.sin(angle) * 0.48,
            pressure: 0.6,
          }
        }),
      },
    ],
    edges: [{ ...baseGraph.edges[0], type: 'bezier', label: '3 km' }],
  }
}
function FeatureDemo({
  id,
  initialRoom,
}: {
  id: ExampleId
  initialRoom?: string
}) {
  const shared = useContext(SharedDiagram)
  const [graph, setGraph] = useState<Graph>(() =>
    id === 'undo-redo'
      ? { nodes: [], edges: [] }
      : id === 'freehand-draw'
        ? initialFreehandGraph()
        : cloneGraph(baseGraph),
  )
  const [selection, setSelection] = useState<string[]>([])
  const [history, setHistory] = useState<Graph[]>([])
  const [future, setFuture] = useState<Graph[]>([])
  const [clipboard, setClipboard] = useState<Graph | null>(null)
  const transaction = useRef<'idle' | 'begin' | 'recording'>('idle'),
    pasteCount = useRef(0),
    pastePosition = useRef<Point | null>(null)
  useEffect(() => {
    const stop = () => {
      transaction.current = 'idle'
    }
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
  }, [])
  const [tool, setTool] = useState<'select' | 'draw' | 'erase'>(
    id === 'freehand-draw' ? 'draw' : 'select',
  )
  const commit = (next: Graph) => {
    if (transaction.current !== 'recording')
      setHistory((current) => [...current.slice(-99), graph])
    if (transaction.current === 'begin') transaction.current = 'recording'
    setFuture([])
    setGraph(next)
  }
  const undo = () => {
    const previous = history[history.length - 1]
    if (!previous) return
    setHistory((current) => current.slice(0, -1))
    setFuture((current) => [graph, ...current])
    setGraph(previous)
  }
  const redo = () => {
    const next = future[0]
    if (!next) return
    setFuture((current) => current.slice(1))
    setHistory((current) => [...current, graph])
    setGraph(next)
  }
  const createPaneNode = (point: Point) => {
    const { graph: next } = createNode(graph, {
      ...point,
      id: crypto.randomUUID(),
      label: 'New node',
      kind: 'process',
      width: 144,
      height: 68,
      color: '#5785bd',
    })
    commit(next)
  }
  const selectedNodeIds = graph.nodes
    .filter((node) => selection.includes(node.id))
    .map((node) => node.id)
  const selectedEdgeIds = graph.edges
    .filter((edge) => selection.includes(edge.id))
    .map((edge) => edge.id)
  const copy = () => {
    if (!selectedNodeIds.length) return false
    pasteCount.current = 0
    setClipboard(copySubgraph(graph, selectedNodeIds, selectedEdgeIds))
    return true
  }
  const cut = () => {
    if (!copy()) return
    commit(deleteElements(graph, [...selectedNodeIds, ...selectedEdgeIds]))
    setSelection([])
  }
  const paste = (position?: Point) => {
    if (!clipboard) return
    const step = position ? 0 : 48 * ++pasteCount.current
    const offset = position
      ? {
          x: position.x - Math.min(...clipboard.nodes.map((node) => node.x)),
          y: position.y - Math.min(...clipboard.nodes.map((node) => node.y)),
        }
      : { x: step, y: step }
    const next = pasteSubgraph(graph, clipboard, offset)
    commit(next.graph)
    setSelection([...next.nodeIds, ...next.edgeIds])
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (shared && !shared.active()) return
      if (
        !(e.ctrlKey || e.metaKey) ||
        (e.target instanceof Element &&
          e.target.closest('input,textarea,select,[contenteditable=true]'))
      )
        return
      const code = e.key.toLowerCase()
      if ((id === 'undo-redo' || id === 'copy-paste') && code === 'z') {
        if (e.shiftKey) redo()
        else undo()
      } else if ((id === 'undo-redo' || id === 'copy-paste') && code === 'y')
        redo()
      else if (id === 'copy-paste' && code === 'c') copy()
      else if (id === 'copy-paste' && code === 'x') cut()
      else if (id === 'copy-paste' && code === 'v')
        paste(pastePosition.current ?? undefined)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  if (id === 'server-image') {
    return (
      <section
        className="graph-demo graph-demo--server-image"
        aria-label="Headless Image Rendering demo"
      >
        <GraphStage
          graph={graph}
          onChange={setGraph}
          selection={selection}
          onSelect={setSelection}
        />
        <ServerImagePreview graph={graph} />
      </section>
    )
  }
  const title = examples.find((example) => example.id === id)?.title
  const body =
    id === 'copy-paste' ? (
      <div className="graph-demo__toolbar">
        <button type="button" onClick={cut} disabled={!selectedNodeIds.length}>
          Cut
        </button>
        <button type="button" onClick={copy} disabled={!selectedNodeIds.length}>
          Copy
        </button>
        <button type="button" onClick={() => paste()} disabled={!clipboard}>
          Paste
        </button>
        <p>
          Select nodes on the canvas, then copy and paste them with their
          internal connections.
        </p>
      </div>
    ) : id === 'undo-redo' ? (
      <div className="graph-demo__toolbar">
        <button type="button" disabled={history.length === 0} onClick={undo}>
          Undo
        </button>
        <button type="button" disabled={future.length === 0} onClick={redo}>
          Redo
        </button>
        <p>Add a task on the canvas, then move it and undo the move.</p>
      </div>
    ) : id === 'collaborative' ? (
      <div className="graph-demo__toolbar">
        <Collaboration
          key={initialRoom}
          graph={graph}
          onChange={commit}
          protocol="yjs"
          initialRoom={initialRoom}
        />
        <p>Right-click the canvas to add a node.</p>
      </div>
    ) : id === 'freehand-draw' ? (
      <div className="graph-demo__toolbar">
        <button
          type="button"
          aria-pressed={tool === 'draw'}
          onClick={() => setTool('draw')}
        >
          Drawing Mode
        </button>
        <button
          type="button"
          aria-pressed={tool === 'select'}
          onClick={() => setTool('select')}
        >
          Selection Mode
        </button>
        <button
          type="button"
          aria-pressed={tool === 'erase'}
          onClick={() => setTool('erase')}
        >
          Erase Mode
        </button>
        <p>Draw on the canvas to create a persisted freehand node.</p>
      </div>
    ) : null
  return (
    <section
      className="graph-demo"
      aria-label={`${title} demo`}
      onPointerDownCapture={() => {
        transaction.current = 'begin'
      }}
    >
      {body}
      <GraphStage
        graph={graph}
        onChange={commit}
        selection={selection}
        onSelect={setSelection}
        tool={tool}
        onPaneMouseMove={
          id === 'copy-paste'
            ? (position) => {
                pastePosition.current = position
              }
            : undefined
        }
        onPaneCreate={id === 'collaborative' ? createPaneNode : undefined}
        onPaneClick={id === 'undo-redo' ? createPaneNode : undefined}
      />
    </section>
  )
}

export function GraphDemo({
  id: active,
  initialRoom,
}: {
  id: ExampleId
  initialRoom?: string
}) {
  return active === 'expand-collapse' ? (
    <TreeDemo />
  ) : active === 'dynamic-layouting' ? (
    <DynamicLayoutDemo />
  ) : active === 'auto-layout' ? (
    <AutoLayoutDemo />
  ) : active === 'force-layout' ? (
    <ForceLayoutDemo />
  ) : active === 'shapes' ? (
    <ShapesDemo />
  ) : active === 'helper-lines' ? (
    <HelperLinesDemo />
  ) : active === 'node-position-animation' ? (
    <NodePositionAnimationDemo />
  ) : active === 'edge-routing' ? (
    <RoutedPortsDemo />
  ) : active === 'editable-edge' ? (
    <EditableEdgeDemo />
  ) : active === 'selection-grouping' ? (
    <SelectionGroupingDemo />
  ) : active === 'parent-child-relation' ? (
    <DynamicGroupingDemo />
  ) : (
    <FeatureDemo key={active} id={active} initialRoom={initialRoom} />
  )
}

export default function Demos({
  standaloneExample,
  embedded = false,
  initialRoom,
}: {
  standaloneExample: ExampleId
  embedded?: boolean
  initialRoom?: string
}) {
  const Container = embedded ? 'section' : 'main'
  const standaloneRoom =
    !embedded && standaloneExample === 'collaborative'
      ? /^\/rooms\/yjs\/([a-zA-Z0-9_-]{1,80})\/?$/.exec(location.pathname)?.[1]
      : undefined
  return (
    <Container className="graph-examples">
      <h1>{examples.find((e) => e.id === standaloneExample)?.title}</h1>
      <GraphDemo
        id={standaloneExample}
        initialRoom={initialRoom ?? standaloneRoom}
      />
    </Container>
  )
}
