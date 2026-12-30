import {
  type PointerEvent as ReactPointerEvent,
  type MouseEvent as ReactMouseEvent,
  type CSSProperties,
  type WheelEvent as ReactWheelEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  collectDeletions,
  type FlowEdge,
  type FlowNode,
  type Graph,
} from './model'
import { strokePath } from './whiteboardGeometry'
import { expandParents, moveNodes } from './moveNodes'
import Whiteboard from './Whiteboard'
import { Icon, type IconName } from './Icon'
import { palette } from './palette'
import { applyCanvasWheel, isWheelIgnoredTarget } from './canvasWheel'
import { edgeRoute, routePath } from './edgeGeometry'
import { edgePathBuilders } from '../paths'
import { isConnectionDirectionValid } from './connection'
import type { ConnectionLineType } from '../types'
import { SharedDiagram, diagramScale } from './sharedDiagram'
import { CanvasControls } from '../CanvasControls'
import { EdgeText } from '../EdgeText'
import '../tokens.css'
import { ConnectedPortsContext, type ConnectedPorts } from '../nodeContext'
import { ConnectorButton } from './ConnectorButton'
import './Canvas.css'

export type Viewport = { x: number; y: number; zoom: number }

type FitBox = Pick<FlowNode, 'x' | 'y' | 'width' | 'height'>

type CanvasProps = {
  presentation?: import('../presentation').CanvasPresentation
  graph: Graph
  onChange: (graph: Graph) => void
  selectionKey?: (kind: 'node' | 'edge', id: string) => string
  selection: string[]
  onSelect: (ids: string[]) => void
  tool: 'select' | 'pan' | 'lasso' | 'rectangle' | 'draw' | 'erase'
  alignmentGuides?: boolean
  lassoMode?: 'full' | 'partial'
  freehandEdges?: boolean
  snap: boolean
  snapGrid?: [number, number]
  onPaletteDrop?: (kind: string, x: number, y: number) => void
  renderNode?: (node: FlowNode) => ReactNode
  viewport?: Viewport
  defaultViewport?: Viewport
  onViewportChange?: (viewport: Viewport) => void
  fitView?: boolean
  fitViewMaxZoom?: number
  fitViewNodes?: FitBox[]
  interactionToggle?: { locked: boolean; toggle: () => void }
  showControls?: boolean
  showMiniMap?: boolean
  showBackground?: boolean
  showNodeResizeControls?: boolean
  onCanvasReady?: (api: {
    fitView: () => void
    setViewport: (viewport: Viewport) => void
    getViewport: () => Viewport
  }) => void
  contextMenu?: boolean
  onNodeContextMenu?: (event: ReactMouseEvent, node: FlowNode) => void
  onEdgeContextMenu?: (event: ReactMouseEvent, edge: FlowEdge) => void
  onControlPointSelect?: (edgeId: string, index: number) => void
  onControlPointRemove?: (edgeId: string, index: number) => void
  onNodeClick?: (event: ReactMouseEvent, node: FlowNode) => void
  onNodeDoubleClick?: (event: ReactMouseEvent, node: FlowNode) => void
  onEdgeClick?: (event: ReactMouseEvent, edge: FlowEdge) => void
  onEdgeDoubleClick?: (event: ReactMouseEvent, edge: FlowEdge) => void
  handles?: CanvasHandle[]
  customHandleNodeIds?: string[]
  edgeHandles?: Record<
    string,
    { sourceHandle?: string | null; targetHandle?: string | null }
  >
  onHandleConnect?: (connection: CanvasConnection) => void
  onHandleReconnect?: (edgeId: string, connection: CanvasConnection) => void
  isValidConnection?: (connection: CanvasConnection) => boolean
  resolveEdgeGeometry?: (
    edge: FlowEdge,
    geometry: CanvasEdgeGeometry,
  ) => CanvasEdgeGeometry
  renderEdge?: (edge: FlowEdge, geometry: CanvasEdgeGeometry) => ReactNode
  connectionLineContainerStyle?: CSSProperties
  renderConnectionLine?: (geometry: CanvasConnectionLineGeometry) => ReactNode
  connectionLineType?: ConnectionLineType | 'bezier'
  connectionLineStyle?: CSSProperties
  connectionMode?: 'strict' | 'loose'
  isNodeDraggable?: (nodeId: string) => boolean
  isNodeConnectable?: (nodeId: string) => boolean
  isNodeSelectable?: (nodeId: string) => boolean
  isEdgeSelectable?: (edgeId: string) => boolean
  isNodeDeletable?: (nodeId: string) => boolean
  isEdgeDeletable?: (edgeId: string) => boolean
  onInteractionChange?: (state: CanvasInteractionState) => void
  minZoom?: number
  maxZoom?: number
  nodeExtent?: [[number, number], [number, number]]
  getNodeExtent?: (
    nodeId: string,
  ) => [[number, number], [number, number]] | undefined
  getNodeDragHandle?: (nodeId: string) => string | undefined
  shouldExpandParent?: (nodeId: string) => boolean
  translateExtent?: [[number, number], [number, number]]
  panOnDrag?: boolean | number[]
  panOnScroll?: boolean
  zoomOnScroll?: boolean
  zoomOnDoubleClick?: boolean
  zoomOnPinch?: boolean
  preventScrolling?: boolean
  selectionOnDrag?: boolean
  selectNodesOnDrag?: boolean
  selectionKeyCode?: string | string[] | null
  panActivationKeyCode?: string | string[] | null
  zoomActivationKeyCode?: string | string[] | null
  panOnScrollMode?: 'free' | 'vertical' | 'horizontal'
  panOnScrollSpeed?: number
  selectionMode?: 'partial' | 'full'
  deleteKeyCode?: string | string[] | null
  multiSelectionKeyCode?: string | string[]
  dragThreshold?: number
  paneDragThreshold?: number
  autoPanOnNodeDrag?: boolean
  autoPanOnConnect?: boolean
  autoPanSpeed?: number
  autoPanOnSelection?: boolean
  noDragClassName?: string
  noPanClassName?: string
  noWheelClassName?: string
  connectionRadius?: number
  reconnectRadius?: number
  connectionDragThreshold?: number
  connectOnClick?: boolean
  onPaneClick?: (event: ReactMouseEvent) => void
  onPaneContextMenu?: (event: ReactMouseEvent) => void
  onPaneScroll?: (event: ReactWheelEvent) => void
  onPaneMouseEnter?: (event: ReactMouseEvent) => void
  onPaneMouseMove?: (event: ReactMouseEvent) => void
  onPaneMouseLeave?: (event: ReactMouseEvent) => void
  onNodeDragStart?: (
    event: ReactPointerEvent,
    node: FlowNode,
    nodes: FlowNode[],
  ) => void
  onNodeDrag?: (
    event: ReactPointerEvent,
    node: FlowNode,
    nodes: FlowNode[],
  ) => void
  onNodeDragStop?: (
    event: ReactPointerEvent,
    node: FlowNode,
    nodes: FlowNode[],
  ) => void
  onConnectStart?: (
    event: ReactPointerEvent | PointerEvent,
    nodeId: string,
    handleId: string | null,
    handleType: 'source' | 'target',
  ) => void
  onConnectEnd?: (
    event: ReactPointerEvent,
    connection: CanvasConnection | null,
  ) => void
  onReconnectStart?: (
    event: ReactPointerEvent,
    edgeId: string,
    end: 'source' | 'target',
  ) => void
  onReconnectEnd?: (
    event: ReactPointerEvent,
    edgeId: string,
    end: 'source' | 'target',
    connection: CanvasConnection | null,
  ) => void
  onMoveStart?: (
    viewport: Viewport,
    event: MouseEvent | TouchEvent | null,
  ) => void
  onMove?: (viewport: Viewport, event: MouseEvent | TouchEvent | null) => void
  onMoveEnd?: (
    viewport: Viewport,
    event: MouseEvent | TouchEvent | null,
  ) => void
  onBeforeDelete?: (selection: {
    nodes: FlowNode[]
    edges: FlowEdge[]
  }) =>
    | boolean
    | { nodes: FlowNode[]; edges: FlowEdge[] }
    | Promise<boolean | { nodes: FlowNode[]; edges: FlowEdge[] }>
  onClickConnectStart?: (
    event: MouseEvent,
    nodeId: string,
    handleId: string | null,
    handleType: 'source' | 'target',
  ) => void
  onClickConnectEnd?: (
    event: MouseEvent,
    connection: CanvasConnection | null,
  ) => void
  onSelectionStart?: (event: ReactPointerEvent) => void
  onSelectionEnd?: (event: ReactPointerEvent) => void
  onSelectionDragStart?: (event: ReactPointerEvent, nodes: FlowNode[]) => void
  onSelectionDrag?: (event: ReactPointerEvent, nodes: FlowNode[]) => void
  onSelectionDragStop?: (event: ReactPointerEvent, nodes: FlowNode[]) => void
  onSelectionContextMenu?: (event: ReactMouseEvent, nodes: FlowNode[]) => void
}

export type CanvasInteractionState = {
  connection: {
    inProgress: boolean
    fromNodeId: string | null
    toNodeId: string | null
    from: Point | null
    fromHandle: CanvasHandle | null
    fromPosition: CanvasHandle['position'] | null
    to: Point | null
    toHandle: CanvasHandle | null
    toPosition: CanvasHandle['position'] | null
    pointer: Point | null
    isValid: boolean | null
  }
  paneDragging: boolean
  userSelectionRect: {
    x: number
    y: number
    width: number
    height: number
  } | null
}

export type CanvasHandle = {
  nodeId: string
  id: string | null
  type: 'source' | 'target'
  x: number
  y: number
  position: 'left' | 'right' | 'top' | 'bottom'
}
export type CanvasConnection = {
  source: string
  target: string
  sourceHandle: string | null
  targetHandle: string | null
}
export type CanvasEdgeGeometry = {
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  sourcePosition: CanvasHandle['position']
  targetPosition: CanvasHandle['position']
  path: string
  labelX: number
  labelY: number
  markerId: string
}
type CanvasConnectionLineGeometry = {
  source: string
  sourceHandle: string | null
  fromX: number
  fromY: number
  toX: number
  toY: number
  fromPosition: CanvasHandle['position']
  path: string
}

type Point = { x: number; y: number }
type ResizeParams = { x: number; y: number; width: number; height: number }
type ResizeCallback = (
  event: PointerEvent | ReactPointerEvent,
  params: ResizeParams,
) => void
type ResizeElement = HTMLElement & {
  __freeflowResize?: {
    position: string
    keepAspectRatio: boolean
    shouldResize?: (
      event: PointerEvent | ReactPointerEvent,
      params: ResizeParams,
    ) => boolean
    onResizeStart?: (event: PointerEvent, params: ResizeParams) => void
    onResize?: ResizeCallback
    onResizeEnd?: ResizeCallback
  }
}
type Gesture =
  | { kind: 'pan'; start: Point; viewport: Viewport }
  | {
      kind: 'drag'
      anchorId: string
      start: Point
      origins: Map<string, Point>
      activated: boolean
    }
  | {
      kind: 'resize'
      start: Point
      node: FlowNode
      minWidth: number
      minHeight: number
      maxWidth: number
      maxHeight: number
      position: string
      keepAspectRatio: boolean
      shouldResize?: (
        event: PointerEvent | ReactPointerEvent,
        params: ResizeParams,
      ) => boolean
      onResize?: ResizeCallback
      onResizeEnd?: ResizeCallback
    }
  | { kind: 'marquee'; start: Point; additive: boolean }
  | { kind: 'control'; edgeId: string; pointIndex: number; points: Point[] }
  | {
      kind: 'reconnect'
      edgeId: string
      end: 'source' | 'target'
      current: Point
    }
  | {
      kind: 'connect'
      stroke?: Point[]
      source: string
      sourceHandle: string | null
      fromType: 'source' | 'target'
      start: Point
      dragged: boolean
      current: Point
    }

const GRID_SIZE = 20
const MIN_ZOOM = Number.EPSILON
const MAX_ZOOM = 2.5

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function keyList(value: string | string[] | null) {
  return value === null ? [] : Array.isArray(value) ? value : [value]
}

function screenPoint(
  event: { clientX: number; clientY: number },
  element: HTMLElement,
) {
  const bounds = element.getBoundingClientRect()
  const scale = diagramScale(element)
  return {
    x: (event.clientX - bounds.left) / scale,
    y: (event.clientY - bounds.top) / scale,
  }
}

function flowPoint(point: Point, viewport: Viewport) {
  return {
    x: (point.x - viewport.x) / viewport.zoom,
    y: (point.y - viewport.y) / viewport.zoom,
  }
}

function nodeCenter(node: FlowNode) {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 }
}

function nodeIcon(kind: string): IconName {
  return (
    palette.find((item) => item.kind === kind)?.icon ??
    (kind === 'group' ? 'layers' : 'box')
  )
}

function defaultHandleStyle(position: CanvasHandle['position']): CSSProperties {
  switch (position) {
    case 'left':
      return { left: -1, top: '50%', transform: 'translate(-50%, -50%)' }
    case 'right':
      return { right: -1, top: '50%', transform: 'translate(50%, -50%)' }
    case 'top':
      return { top: -1, left: '50%', transform: 'translate(-50%, -50%)' }
    case 'bottom':
      return { bottom: -1, left: '50%', transform: 'translate(-50%, 50%)' }
  }
}

function oppositePosition(
  position: CanvasHandle['position'],
): CanvasHandle['position'] {
  switch (position) {
    case 'left':
      return 'right'
    case 'right':
      return 'left'
    case 'top':
      return 'bottom'
    case 'bottom':
      return 'top'
  }
}

function edgeEndpoints(
  start: Point,
  end: Point,
  sourcePosition: CanvasHandle['position'],
  targetPosition: CanvasHandle['position'],
) {
  return {
    sourceX: start.x,
    sourceY: start.y,
    targetX: end.x,
    targetY: end.y,
    sourcePosition,
    targetPosition,
  }
}

function previewPath(
  type: ConnectionLineType | 'bezier',
  from: Point,
  to: Point,
  fromPosition: CanvasHandle['position'],
  toPosition: CanvasHandle['position'] = oppositePosition(fromPosition),
) {
  const params = edgeEndpoints(from, to, fromPosition, toPosition)
  return edgePathBuilders[type](params)[0]
}

function fitViewport(
  nodes: FitBox[],
  width: number,
  height: number,
  minZoom = MIN_ZOOM,
  maxZoom = 1.5,
): Viewport {
  if (nodes.length === 0) return { x: width / 2, y: height / 2, zoom: 1 }
  const left = Math.min(...nodes.map((node) => node.x))
  const top = Math.min(...nodes.map((node) => node.y))
  const right = Math.max(...nodes.map((node) => node.x + node.width))
  const bottom = Math.max(...nodes.map((node) => node.y + node.height))
  const padding = Math.min(70, width * 0.1, height * 0.1)
  const zoom = clamp(
    Math.min(
      (width - padding * 2) / Math.max(right - left, 1),
      (height - padding * 2) / Math.max(bottom - top, 1),
    ),
    minZoom,
    maxZoom,
  )
  return {
    x: width / 2 - ((left + right) / 2) * zoom,
    y: height / 2 - ((top + bottom) / 2) * zoom,
    zoom,
  }
}

function Canvas({
  graph,
  onChange,
  selection,
  selectionKey = (_kind, id) => id,
  onSelect,
  tool,
  snap,
  alignmentGuides,
  lassoMode,
  freehandEdges = false,
  snapGrid = [GRID_SIZE, GRID_SIZE],
  presentation,
  onPaletteDrop,
  renderNode,
  viewport: controlledViewport,
  defaultViewport,
  onViewportChange,
  fitView = true,
  fitViewNodes,
  interactionToggle,
  showControls = true,
  showMiniMap = true,
  showBackground = true,
  showNodeResizeControls = true,
  onCanvasReady,
  contextMenu = true,
  onNodeContextMenu,
  onEdgeContextMenu,
  onControlPointSelect,
  onControlPointRemove,
  onNodeClick,
  onNodeDoubleClick,
  onEdgeClick,
  onEdgeDoubleClick,
  handles = [],
  customHandleNodeIds = [],
  edgeHandles = {},
  onHandleConnect,
  onHandleReconnect,
  isValidConnection,
  resolveEdgeGeometry,
  renderEdge,
  connectionLineContainerStyle,
  renderConnectionLine,
  connectionLineType = 'default',
  connectionLineStyle,
  connectionMode = 'strict',
  isNodeDraggable,
  isNodeConnectable,
  isNodeSelectable,
  isEdgeSelectable,
  isNodeDeletable,
  isEdgeDeletable,
  onInteractionChange,
  minZoom: specifiedMinZoom,
  maxZoom = MAX_ZOOM,
  fitViewMaxZoom = maxZoom,
  nodeExtent,
  getNodeExtent,
  getNodeDragHandle,
  shouldExpandParent,
  translateExtent,
  panOnDrag = false,
  panOnScroll = false,
  zoomOnScroll = true,
  zoomOnDoubleClick = true,
  zoomOnPinch = true,
  preventScrolling = true,
  selectionOnDrag = true,
  selectNodesOnDrag = true,
  selectionKeyCode = 'Shift',
  panActivationKeyCode = ' ',
  zoomActivationKeyCode = ['Meta', 'Control'],
  panOnScrollMode = 'free',
  panOnScrollSpeed = 1,
  selectionMode = 'partial',
  deleteKeyCode = ['Delete', 'Backspace'],
  multiSelectionKeyCode = 'Shift',
  dragThreshold = 0,
  paneDragThreshold = 0,
  autoPanOnNodeDrag = true,
  autoPanOnConnect = true,
  autoPanSpeed = 15,
  autoPanOnSelection = true,
  noDragClassName = 'nodrag',
  noPanClassName = 'nopan',
  noWheelClassName = 'nowheel',
  connectionRadius = 20,
  reconnectRadius = 20,
  connectionDragThreshold = 1,
  connectOnClick = true,
  onPaneClick,
  onPaneContextMenu,
  onPaneScroll,
  onPaneMouseEnter,
  onPaneMouseMove,
  onPaneMouseLeave,
  onNodeDragStart,
  onNodeDrag,
  onNodeDragStop,
  onConnectStart,
  onConnectEnd,
  onReconnectStart,
  onReconnectEnd,
  onMoveStart,
  onMove,
  onMoveEnd,
  onBeforeDelete,
  onClickConnectStart,
  onClickConnectEnd,
  onSelectionStart,
  onSelectionEnd,
  onSelectionDragStart,
  onSelectionDrag,
  onSelectionDragStop,
  onSelectionContextMenu,
}: CanvasProps) {
  const shared = useContext(SharedDiagram)
  const sharedDrag = useRef<{
    x: number
    y: number
    viewport: Viewport
  } | null>(null)
  const canvasRef = useRef<HTMLElement>(null)
  const arrowMarkerId = useId()
  const surfaceRef = useRef<HTMLButtonElement>(null)
  const fitted = useRef(false)
  const lastFitNodes = useRef<FitBox[] | undefined>(undefined)
  const latestResize = useRef<ResizeParams | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const pressedKeys = useRef(new Set<string>())
  const clickConnection = useRef<{
    nodeId: string
    handleId: string | null
    type: 'source' | 'target'
  } | null>(null)
  const activeReconnect = useRef<{
    edgeId: string
    end: 'source' | 'target'
  } | null>(null)
  const pinch = useRef<{
    distance: number
    viewport: Viewport
    midpoint: Point
  } | null>(null)
  const [uncontrolledViewport, setUncontrolledViewport] = useState<Viewport>(
    controlledViewport ?? defaultViewport ?? { x: 100, y: 80, zoom: 1 },
  )
  const minZoom = specifiedMinZoom ?? MIN_ZOOM
  const fitZoomLimit = clamp(fitViewMaxZoom, minZoom, maxZoom)
  const viewport = controlledViewport ?? uncontrolledViewport
  const gestureMinZoom = specifiedMinZoom ?? Math.min(0.1, viewport.zoom)
  const viewportRef = useRef(viewport)
  const onViewportChangeRef = useRef(onViewportChange)
  const onMoveRef = useRef(onMove)
  useLayoutEffect(() => {
    viewportRef.current = viewport
    onViewportChangeRef.current = onViewportChange
    onMoveRef.current = onMove
  }, [viewport, onViewportChange, onMove])
  const setCanvasViewport = useCallback(
    (
      next: Viewport | ((current: Viewport) => Viewport),
      constraintsOnly = false,
      event: MouseEvent | TouchEvent | null = null,
    ) => {
      const requested =
        typeof next === 'function' ? next(viewportRef.current) : next
      const zoom = clamp(requested.zoom, minZoom, maxZoom)
      let resolved = { ...requested, zoom }
      const canvas = canvasRef.current
      if (translateExtent && canvas) {
        const [[minX, minY], [maxX, maxY]] = translateExtent
        resolved = {
          ...resolved,
          x: clamp(resolved.x, canvas.clientWidth - maxX * zoom, -minX * zoom),
          y: clamp(resolved.y, canvas.clientHeight - maxY * zoom, -minY * zoom),
        }
      }
      const previous = viewportRef.current
      if (
        constraintsOnly &&
        resolved.x === previous.x &&
        resolved.y === previous.y &&
        resolved.zoom === previous.zoom
      )
        return previous
      viewportRef.current = resolved
      if (!controlledViewport) setUncontrolledViewport(resolved)
      onViewportChangeRef.current?.(resolved)
      onMoveRef.current?.(resolved, event)
      return resolved
    },
    [controlledViewport, maxZoom, minZoom, translateExtent],
  )
  useEffect(() => {
    setCanvasViewport(viewportRef.current, true)
  }, [maxZoom, minZoom, setCanvasViewport, translateExtent])
  const [internalLocked, setInternalLocked] = useState(false)
  const effectiveLocked = interactionToggle
    ? interactionToggle.locked
    : internalLocked
  const toggleLock = interactionToggle
    ? interactionToggle.toggle
    : () => {
        setInternalLocked((current) => !current)
        onSelect([])
      }
  const effectiveDraggable = (id: string) =>
    !effectiveLocked && (isNodeDraggable?.(id) ?? true)
  const effectiveSelectable = (id: string) =>
    !effectiveLocked && (isNodeSelectable?.(id) ?? true)
  const effectiveEdgeSelectable = (id: string) =>
    !effectiveLocked && (isEdgeSelectable?.(id) ?? true)
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [connectionSource, setConnectionSource] = useState<string | null>(null)
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({})
  const [editingEdge, setEditingEdge] = useState<string | null>(null)
  const lastNodeDown = useRef<{
    id: string
    time: number
    x: number
    y: number
  } | null>(null)
  const [marquee, setMarquee] = useState<{ start: Point; end: Point } | null>(
    null,
  )
  const [connectionPoint, setConnectionPoint] = useState<Point | null>(null)
  const [connectionTarget, setConnectionTarget] = useState<{
    nodeId: string
    handle: CanvasHandle
    connection: CanvasConnection
    isValid: boolean
  } | null>(null)
  const [menu, setMenu] = useState<{
    type: 'node' | 'edge' | 'pane'
    id: string
    x: number
    y: number
  } | null>(null)

  useEffect(() => {
    const listeners = new AbortController()
    const { signal } = listeners
    const keys = pressedKeys.current
    window.addEventListener('blur', () => keys.clear(), { signal })
    window.addEventListener('keyup', (event) => keys.delete(event.key), {
      signal,
    })
    window.addEventListener(
      'keydown',
      (event) => {
        keys.add(event.key)
        const canvas = canvasRef.current
        if (!freehandEdges || event.code !== 'Space' || !canvas) return
        if (
          !canvas.matches(':hover') &&
          !canvas.contains(document.activeElement)
        )
          return
        if (
          event.target instanceof Element &&
          event.target.closest(
            'input,textarea,select,button,[contenteditable=true]',
          )
        )
          return
        event.preventDefault()
      },
      { signal },
    )
    return () => {
      listeners.abort()
      keys.clear()
    }
  }, [freehandEdges])

  useEffect(() => {
    if (!onInteractionChange) return
    const connecting = gesture?.kind === 'connect'
    const fromHandle = connecting
      ? (handles.find(
          (handle) =>
            handle.nodeId === gesture.source &&
            handle.type === gesture.fromType &&
            handle.id === gesture.sourceHandle,
        ) ?? null)
      : null
    const toPosition =
      connectionTarget?.handle.position ??
      (fromHandle?.position === 'left'
        ? 'right'
        : fromHandle?.position === 'right'
          ? 'left'
          : fromHandle?.position === 'top'
            ? 'bottom'
            : 'top')
    onInteractionChange({
      connection: {
        inProgress: connecting,
        fromNodeId: connecting ? gesture.source : null,
        toNodeId: connecting ? (connectionTarget?.nodeId ?? null) : null,
        from: fromHandle,
        fromHandle,
        fromPosition: fromHandle?.position ?? null,
        to: connecting ? (connectionTarget?.handle ?? gesture.current) : null,
        toHandle: connecting ? (connectionTarget?.handle ?? null) : null,
        toPosition: connecting ? toPosition : null,
        pointer: connecting
          ? {
              x: gesture.current.x * viewport.zoom + viewport.x,
              y: gesture.current.y * viewport.zoom + viewport.y,
            }
          : null,
        isValid: connecting ? (connectionTarget?.isValid ?? null) : null,
      },
      paneDragging: gesture?.kind === 'pan',
      userSelectionRect: marquee
        ? {
            x: Math.min(marquee.start.x, marquee.end.x),
            y: Math.min(marquee.start.y, marquee.end.y),
            width: Math.abs(marquee.end.x - marquee.start.x),
            height: Math.abs(marquee.end.y - marquee.start.y),
          }
        : null,
    })
  }, [
    connectionTarget,
    gesture,
    handles,
    marquee,
    onInteractionChange,
    viewport,
  ])

  const nodesById = useMemo(
    () => new Map(graph.nodes.map((node) => [node.id, node])),
    [graph.nodes],
  )
  const nodesWithHandles = useMemo(
    () => new Set(customHandleNodeIds),
    [customHandleNodeIds],
  )

  // The rendered edge, reconnect controls and port visibility share the same anchors.
  const { endpointsByEdge, connectedPorts } = useMemo(() => {
    const connectedPorts = new Map<string, ConnectedPorts>()
    const mark = (
      nodeId: string,
      type: CanvasHandle['type'],
      id: string | null | undefined,
    ) => {
      let ports = connectedPorts.get(nodeId)
      if (!ports) {
        ports = { source: new Set(), target: new Set() }
        connectedPorts.set(nodeId, ports)
      }
      ports[type].add(id ?? '')
    }
    const byNode = new Map<string, CanvasHandle[]>()
    for (const handle of handles) {
      const group = byNode.get(handle.nodeId)
      if (group) group.push(handle)
      else byNode.set(handle.nodeId, [handle])
    }
    const resolve = (
      nodeId: string,
      type: CanvasHandle['type'],
      id: string | null | undefined,
    ) => {
      const candidates = byNode
        .get(nodeId)
        ?.filter(
          (h) =>
            h.type === type ||
            (type === 'target' && connectionMode === 'loose'),
        )
      if (!candidates) return
      const exact = candidates.find(
        (h) => h.id === (id ?? null) && h.type === type,
      )
      if (exact) return exact
      if (id != null) return candidates.find((h) => h.id === id)
      // An edge with no port ID can still address a node's single named port.
      const sameType = candidates.filter((h) => h.type === type)
      if (sameType.length === 1) return sameType[0]
      if (candidates.length === 1) return candidates[0]
    }
    const endpointsByEdge = new Map(
      graph.edges.map((edge) => {
        const meta = edgeHandles[edge.id]
        const sourceHandle = resolve(edge.source, 'source', meta?.sourceHandle)
        const targetHandle = resolve(edge.target, 'target', meta?.targetHandle)

        mark(edge.source, 'source', sourceHandle?.id)
        mark(edge.target, targetHandle?.type ?? 'target', targetHandle?.id)
        return [edge.id, { sourceHandle, targetHandle }]
      }),
    )
    return { endpointsByEdge, connectedPorts }
  }, [graph.edges, handles, edgeHandles, connectionMode])

  const nodeRoles = useMemo(() => {
    const inDeg = new Map<string, number>()
    const outDeg = new Map<string, number>()
    for (const edge of graph.edges) {
      outDeg.set(edge.source, (outDeg.get(edge.source) ?? 0) + 1)
      inDeg.set(edge.target, (inDeg.get(edge.target) ?? 0) + 1)
    }
    const roles = new Map<string, 'source' | 'accent' | 'process'>()
    for (const node of graph.nodes) {
      const k = node.kind
      const ins = inDeg.get(node.id) ?? 0
      const outs = outDeg.get(node.id) ?? 0
      if (
        k === 'input' ||
        k === 'trigger' ||
        k === 'source' ||
        (ins === 0 && outs > 0)
      ) {
        roles.set(node.id, 'source')
      } else if (
        k === 'decision' ||
        k === 'agent' ||
        k === 'model' ||
        k === 'output' ||
        (outs >= 2 && ins >= 1) ||
        (outs === 0 && ins > 0)
      ) {
        roles.set(node.id, 'accent')
      } else {
        roles.set(node.id, 'process')
      }
    }
    return roles
  }, [graph.nodes, graph.edges])

  const minimapBounds = useMemo(() => {
    if (!graph.nodes.length) return { left: 0, top: 0, width: 1, height: 1 }
    const left = Math.min(...graph.nodes.map((node) => node.x))
    const top = Math.min(...graph.nodes.map((node) => node.y))
    const right = Math.max(...graph.nodes.map((node) => node.x + node.width))
    const bottom = Math.max(...graph.nodes.map((node) => node.y + node.height))
    return {
      left,
      top,
      width: Math.max(right - left, 1),
      height: Math.max(bottom - top, 1),
    }
  }, [graph.nodes])
  const connectionStart = connectionSource
    ? nodesById.get(connectionSource)
    : undefined
  const activeConnectionHandle =
    gesture?.kind === 'connect'
      ? handles.find(
          (handle) =>
            handle.nodeId === gesture.source &&
            handle.id === gesture.sourceHandle &&
            handle.type === gesture.fromType,
        )
      : undefined

  useLayoutEffect(() => {
    const layoutRequested =
      fitViewNodes !== undefined && fitViewNodes !== lastFitNodes.current
    if (!layoutRequested && (!fitView || fitted.current)) return
    const canvas = canvasRef.current
    if (!canvas || canvas.clientWidth <= 0 || canvas.clientHeight <= 0) return
    fitted.current = true
    lastFitNodes.current = fitViewNodes
    setCanvasViewport(
      fitViewport(
        fitViewNodes ?? graph.nodes,
        canvas.clientWidth,
        canvas.clientHeight,
        minZoom,
        fitZoomLimit,
      ),
    )
  }, [
    fitView,
    fitViewNodes,
    graph.nodes,
    fitZoomLimit,
    minZoom,
    setCanvasViewport,
  ])

  useEffect(() => {
    if (!fitView || typeof ResizeObserver === 'undefined') return
    const canvas = canvasRef.current
    if (!canvas) return
    let lastW = canvas.clientWidth
    let lastH = canvas.clientHeight
    const observer = new ResizeObserver(() => {
      if (canvas.clientWidth <= 0 || canvas.clientHeight <= 0) return
      if (
        fitted.current &&
        canvas.clientWidth === lastW &&
        canvas.clientHeight === lastH
      )
        return
      fitted.current = true
      lastFitNodes.current = fitViewNodes
      lastW = canvas.clientWidth
      lastH = canvas.clientHeight
      setCanvasViewport(
        fitViewport(
          fitViewNodes ?? graph.nodes,
          canvas.clientWidth,
          canvas.clientHeight,
          minZoom,
          fitZoomLimit,
        ),
      )
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [
    fitView,
    fitViewNodes,
    fitZoomLimit,
    graph.nodes,
    minZoom,
    setCanvasViewport,
  ])

  const updateZoom = useCallback(
    (
      nextZoom: number,
      anchor?: Point,
      event: MouseEvent | TouchEvent | null = null,
    ) => {
      setCanvasViewport(
        (current) => {
          const zoom = clamp(nextZoom, gestureMinZoom, maxZoom)
          const canvas = canvasRef.current
          const center = anchor ?? {
            x: (canvas?.clientWidth ?? 0) / 2,
            y: (canvas?.clientHeight ?? 0) / 2,
          }
          const before = flowPoint(center, current)
          return {
            x: center.x - before.x * zoom,
            y: center.y - before.y * zoom,
            zoom,
          }
        },
        false,
        event,
      )
    },
    [maxZoom, gestureMinZoom, setCanvasViewport],
  )

  const handleWheel = (event: ReactWheelEvent) => {
    if (isWheelIgnoredTarget(event.target, noWheelClassName)) return
    onPaneScroll?.(event)
    if (preventScrolling) event.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return
    const zoomActive = keyList(zoomActivationKeyCode).some((key) =>
      pressedKeys.current.has(key),
    )
    const next = applyCanvasWheel(viewport, event, {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      minZoom: gestureMinZoom,
      maxZoom,
      zoomOnScroll,
      zoomActive,
      panOnScroll,
      panOnScrollMode,
      panOnScrollSpeed,
    })
    if (!next) return
    onMoveStart?.(viewport, event.nativeEvent)
    const resolved = setCanvasViewport(next, false, event.nativeEvent)
    onMoveEnd?.(resolved, event.nativeEvent)
  }

  const startCanvasGesture = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!canvasRef.current) return
    const point = screenPoint(event, canvasRef.current)
    setMenu(null)
    pointers.current.set(event.pointerId, point)
    if (!shared && zoomOnPinch && pointers.current.size === 2) {
      const [first, second] = [...pointers.current.values()]
      pinch.current = {
        distance: Math.hypot(second.x - first.x, second.y - first.y),
        viewport,
        midpoint: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
      }
      event.currentTarget.setPointerCapture?.(event.pointerId)
      setGesture(null)
      onMoveStart?.(viewport, event.nativeEvent)
      return
    }
    const panButtons = Array.isArray(panOnDrag)
      ? panOnDrag
      : panOnDrag || shared
        ? [0]
        : []
    const panKeyActive = keyList(panActivationKeyCode).some((key) =>
      pressedKeys.current.has(key),
    )
    const selectionKeyActive = keyList(selectionKeyCode).some(
      (key) =>
        pressedKeys.current.has(key) ||
        (key === 'Shift' && event.shiftKey) ||
        (key === 'Control' && event.ctrlKey) ||
        (key === 'Meta' && event.metaKey) ||
        (key === 'Alt' && event.altKey),
    )
    if (
      !(event.target as HTMLElement).closest(`.${noPanClassName}`) &&
      (tool === 'pan' ||
        panKeyActive ||
        (tool === 'select' &&
          panButtons.includes(event.button) &&
          !selectionOnDrag &&
          !selectionKeyActive))
    ) {
      event.currentTarget.setPointerCapture?.(event.pointerId)
      if (shared)
        sharedDrag.current = {
          x: event.clientX,
          y: event.clientY,
          viewport: shared.viewport(),
        }
      setGesture({ kind: 'pan', start: point, viewport })
      onMoveStart?.(viewport, event.nativeEvent)
      return
    }
    if (
      event.button === 0 &&
      tool === 'select' &&
      (selectionOnDrag || selectionKeyActive)
    ) {
      const start = flowPoint(point, viewport)
      const keys = Array.isArray(multiSelectionKeyCode)
        ? multiSelectionKeyCode
        : [multiSelectionKeyCode]
      const additive = keys.some((key) =>
        key === 'Shift'
          ? event.shiftKey
          : key === 'Meta'
            ? event.metaKey
            : key === 'Control'
              ? event.ctrlKey
              : key === 'Alt'
                ? event.altKey
                : false,
      )
      event.currentTarget.setPointerCapture?.(event.pointerId)
      setGesture({ kind: 'marquee', start, additive })
      setMarquee({ start, end: start })
      onSelectionStart?.(event)
      onSelectionDragStart?.(
        event,
        graph.nodes.filter((node) =>
          selection.includes(selectionKey('node', node.id)),
        ),
      )
      if (!additive) onSelect([])
    }
  }

  const startNodeDrag = (event: ReactPointerEvent, node: FlowNode) => {
    if (tool !== 'select' || event.button !== 0 || !canvasRef.current) return
    const interactive = (event.target as HTMLElement).closest(
      'input,textarea,select,button,[contenteditable=true]',
    )
    if ((event.target as HTMLElement).closest(`.${noDragClassName}`)) return
    const dragHandle = getNodeDragHandle?.(node.id)
    if (dragHandle && !(event.target as HTMLElement).closest(dragHandle)) return
    if (interactive && !interactive.classList.contains('flow-node__body'))
      return
    event.stopPropagation()
    surfaceRef.current?.focus({ preventScroll: true })
    if (effectiveSelectable(node.id) === false) return
    const selected = selection.includes(selectionKey('node', node.id))
      ? selection
      : [selectionKey('node', node.id)]
    if (selectNodesOnDrag)
      onSelect(
        event.shiftKey
          ? [...new Set([...selection, selectionKey('node', node.id)])]
          : selected,
      )
    const now = performance.now()
    if (
      lastNodeDown.current &&
      lastNodeDown.current.id === node.id &&
      now - lastNodeDown.current.time < 400 &&
      Math.hypot(
        event.clientX - lastNodeDown.current.x,
        event.clientY - lastNodeDown.current.y,
      ) < 8
    ) {
      event.preventDefault()
      lastNodeDown.current = null
      onNodeDoubleClick?.(event as unknown as ReactMouseEvent, node)
      return
    }
    if (effectiveDraggable(node.id) === false) return
    lastNodeDown.current = {
      id: node.id,
      time: now,
      x: event.clientX,
      y: event.clientY,
    }
    const movingIds = new Set(
      graph.nodes
        .filter((item) => selected.includes(selectionKey('node', item.id)))
        .map((item) => item.id),
    )
    let expanded = true
    while (expanded) {
      expanded = false
      for (const candidate of graph.nodes) {
        if (
          candidate.parentId &&
          movingIds.has(candidate.parentId) &&
          !movingIds.has(candidate.id)
        ) {
          movingIds.add(candidate.id)
          expanded = true
        }
      }
    }
    const origins = new Map(
      graph.nodes
        .filter((candidate) => movingIds.has(candidate.id))
        .map((candidate) => [candidate.id, { x: candidate.x, y: candidate.y }]),
    )
    setGesture({
      kind: 'drag',
      anchorId: node.id,
      start: flowPoint(screenPoint(event, canvasRef.current), viewport),
      origins,
      activated: dragThreshold === 0,
    })
    latestResize.current = {
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
    }
    onNodeDragStart?.(
      event,
      node,
      graph.nodes.filter((candidate) => movingIds.has(candidate.id)),
    )
    surfaceRef.current?.setPointerCapture?.(event.pointerId)
  }

  const startResize = (event: ReactPointerEvent, node: FlowNode) => {
    if (!canvasRef.current) return
    event.stopPropagation()
    setGesture({
      kind: 'resize',
      start: flowPoint(screenPoint(event, canvasRef.current), viewport),
      node,
      minWidth: 120,
      minHeight: 64,
      maxWidth: Number.POSITIVE_INFINITY,
      maxHeight: Number.POSITIVE_INFINITY,
      position: 'bottom-right',
      keepAspectRatio: false,
    })
    surfaceRef.current?.setPointerCapture?.(event.pointerId)
  }

  const moveGesture = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!canvasRef.current) return
    const point = screenPoint(event, canvasRef.current)
    if (
      !shared &&
      ((gesture?.kind === 'drag' && autoPanOnNodeDrag) ||
        (gesture?.kind === 'connect' && autoPanOnConnect) ||
        (gesture?.kind === 'marquee' && autoPanOnSelection))
    ) {
      const margin = 24
      const panX =
        point.x < margin
          ? autoPanSpeed
          : point.x > canvasRef.current.clientWidth - margin
            ? -autoPanSpeed
            : 0
      const panY =
        point.y < margin
          ? autoPanSpeed
          : point.y > canvasRef.current.clientHeight - margin
            ? -autoPanSpeed
            : 0
      if (panX || panY)
        setCanvasViewport(
          (current) => ({
            ...current,
            x: current.x + panX,
            y: current.y + panY,
          }),
          false,
          event.nativeEvent,
        )
    }
    if (pointers.current.has(event.pointerId))
      pointers.current.set(event.pointerId, point)
    if (pinch.current && pointers.current.size >= 2) {
      const [first, second] = [...pointers.current.values()]
      const distance = Math.hypot(second.x - first.x, second.y - first.y)
      const midpoint = {
        x: (first.x + second.x) / 2,
        y: (first.y + second.y) / 2,
      }
      const zoom = clamp(
        (pinch.current.viewport.zoom * distance) /
          Math.max(pinch.current.distance, 1),
        gestureMinZoom,
        maxZoom,
      )
      const world = flowPoint(pinch.current.midpoint, pinch.current.viewport)
      setCanvasViewport(
        {
          x: midpoint.x - world.x * zoom,
          y: midpoint.y - world.y * zoom,
          zoom,
        },
        false,
        event.nativeEvent,
      )
      return
    }
    if (!gesture) return
    if (gesture.kind === 'pan') {
      if (shared && sharedDrag.current) {
        const { x, y, viewport: start } = sharedDrag.current
        shared.move({
          ...start,
          x: start.x + event.clientX - x,
          y: start.y + event.clientY - y,
        })
        return
      }
      if (
        Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) <
        paneDragThreshold
      )
        return
      setCanvasViewport(
        {
          ...gesture.viewport,
          x: gesture.viewport.x + point.x - gesture.start.x,
          y: gesture.viewport.y + point.y - gesture.start.y,
        },
        false,
        event.nativeEvent,
      )
      return
    }
    const current = flowPoint(point, viewport)
    if (gesture.kind === 'marquee') {
      setMarquee({ start: gesture.start, end: current })
      onSelectionDrag?.(
        event,
        graph.nodes.filter((node) =>
          selection.includes(selectionKey('node', node.id)),
        ),
      )
      return
    }
    if (gesture.kind === 'connect') {
      const dragged =
        gesture.dragged ||
        Math.hypot(current.x - gesture.start.x, current.y - gesture.start.y) *
          viewport.zoom >=
          connectionDragThreshold
      setConnectionPoint(current)
      const last = gesture.stroke?.at(-1) ?? gesture.start
      const stroke =
        gesture.stroke &&
        Math.hypot(current.x - last.x, current.y - last.y) * viewport.zoom >= 7
          ? [...gesture.stroke, current]
          : gesture.stroke
      const element = document
        .elementFromPoint?.(event.clientX, event.clientY)
        ?.closest<HTMLElement>(
          '[data-node-target],[data-node-source],[data-flow-handle]',
        )
      let hovered =
        element && element.closest('[data-graph-surface]') === canvasRef.current
          ? handles.find(
              (handle) =>
                handle.nodeId ===
                  (element.dataset.nodeTarget ??
                    element.dataset.nodeSource ??
                    element.dataset.nodeId) &&
                handle.type ===
                  (element.dataset.handleType ??
                    (element.dataset.nodeSource ? 'source' : 'target')) &&
                handle.id === (element.dataset.handleId ?? null),
            )
          : undefined
      if (!hovered) {
        hovered = handles
          .map((handle) => ({
            handle,
            distance:
              Math.hypot(handle.x - current.x, handle.y - current.y) *
              viewport.zoom,
          }))
          .filter((entry) => entry.distance <= connectionRadius)
          .sort((a, b) => a.distance - b.distance)[0]?.handle
      }
      if (hovered) {
        const directionIsValid =
          hovered.nodeId !== gesture.source &&
          isConnectionDirectionValid(
            gesture.fromType,
            hovered.type,
            connectionMode,
          )
        const connection =
          gesture.fromType === 'source'
            ? {
                source: gesture.source,
                target: hovered.nodeId,
                sourceHandle: gesture.sourceHandle,
                targetHandle: hovered.id,
              }
            : {
                source: hovered.nodeId,
                target: gesture.source,
                sourceHandle: hovered.id,
                targetHandle: gesture.sourceHandle,
              }
        setConnectionTarget({
          nodeId: hovered.nodeId,
          handle: hovered,
          connection,
          isValid:
            directionIsValid &&
            (isValidConnection ? isValidConnection(connection) : true),
        })
      } else setConnectionTarget(null)
      setGesture({ ...gesture, current, dragged, stroke })
      return
    }
    if (gesture.kind === 'reconnect') {
      setGesture({ ...gesture, current })
      return
    }
    if (gesture.kind === 'control') {
      onChange({
        ...graph,
        edges: graph.edges.map((edge) =>
          edge.id === gesture.edgeId
            ? {
                ...edge,
                points: gesture.points.map((candidate, index) =>
                  index === gesture.pointIndex ? current : candidate,
                ),
              }
            : edge,
        ),
      })
      return
    }
    const dx = current.x - gesture.start.x
    const dy = current.y - gesture.start.y
    if (gesture.kind === 'resize') {
      const horizontal = gesture.position.includes('left')
        ? -dx
        : gesture.position.includes('right')
          ? dx
          : 0
      const vertical = gesture.position.includes('top')
        ? -dy
        : gesture.position.includes('bottom')
          ? dy
          : 0
      let width = clamp(
        gesture.node.width + horizontal,
        gesture.minWidth,
        gesture.maxWidth,
      )
      let height = clamp(
        gesture.node.height + vertical,
        gesture.minHeight,
        gesture.maxHeight,
      )
      if (gesture.keepAspectRatio) {
        const ratio = gesture.node.width / gesture.node.height
        if (Math.abs(horizontal) >= Math.abs(vertical))
          height = clamp(width / ratio, gesture.minHeight, gesture.maxHeight)
        else width = clamp(height * ratio, gesture.minWidth, gesture.maxWidth)
      }
      const params = {
        x: gesture.position.includes('left')
          ? gesture.node.x + gesture.node.width - width
          : gesture.node.x,
        y: gesture.position.includes('top')
          ? gesture.node.y + gesture.node.height - height
          : gesture.node.y,
        width,
        height,
      }
      if (gesture.shouldResize?.(event, params) === false) return
      latestResize.current = params
      const resized = graph.nodes.map((node) =>
        node.id === gesture.node.id
          ? {
              ...node,
              ...params,
            }
          : node,
      )
      onChange({
        ...graph,
        nodes: expandParents(
          resized,
          new Set([gesture.node.id]),
          shouldExpandParent,
        ),
      })
      gesture.onResize?.(event, params)
      return
    }
    const movingIds = new Set(gesture.origins.keys())
    if (!gesture.activated) {
      if (Math.hypot(dx, dy) * viewport.zoom < dragThreshold) return
      setGesture({
        ...gesture,
        start: {
          x: Math.floor(current.x * viewport.zoom) / viewport.zoom,
          y: Math.floor(current.y * viewport.zoom) / viewport.zoom,
        },
        activated: true,
      })
      return
    }
    if (Math.hypot(dx, dy) * viewport.zoom > 2) {
      lastNodeDown.current = null
    }
    if (!nodesById.has(gesture.anchorId)) return
    const moved = moveNodes(graph.nodes, {
      origins: gesture.origins,
      anchorId: gesture.anchorId,
      delta: { x: dx, y: dy },
      zoom: viewport.zoom,
      snap,
      snapGrid,
      guides: alignmentGuides ?? (snap && !presentation),
      extent: nodeExtent,
      extentFor: getNodeExtent,
    })
    const expanded = expandParents(moved.nodes, movingIds, shouldExpandParent)
    setGuides(moved.guides)
    onChange({ ...graph, nodes: expanded })
    const anchor = expanded.find((n) => n.id === gesture.anchorId)!
    onNodeDrag?.(
      event,
      anchor,
      expanded.filter((n) => movingIds.has(n.id)),
    )
  }

  const endGesture = (event: ReactPointerEvent<HTMLButtonElement>) => {
    sharedDrag.current = null
    pointers.current.delete(event.pointerId)
    if (pinch.current) {
      if (pointers.current.size < 2) {
        pinch.current = null
        onMoveEnd?.(viewportRef.current, event.nativeEvent)
      }
      setGesture(null)
      return
    }
    if (surfaceRef.current?.hasPointerCapture?.(event.pointerId)) {
      surfaceRef.current.releasePointerCapture?.(event.pointerId)
    }
    if (gesture?.kind === 'marquee') {
      const end = flowPoint(screenPoint(event, event.currentTarget), viewport)
      const left = Math.min(gesture.start.x, end.x)
      const right = Math.max(gesture.start.x, end.x)
      const top = Math.min(gesture.start.y, end.y)
      const bottom = Math.max(gesture.start.y, end.y)
      const hits = graph.nodes
        .filter((node) =>
          selectionMode === 'full'
            ? node.x >= left &&
              node.x + node.width <= right &&
              node.y >= top &&
              node.y + node.height <= bottom
            : node.x < right &&
              node.x + node.width > left &&
              node.y < bottom &&
              node.y + node.height > top,
        )
        .map((node) => selectionKey('node', node.id))
      for (const edge of graph.edges) {
        const source = nodesById.get(edge.source)
        const target = nodesById.get(edge.target)
        if (!source || !target || effectiveEdgeSelectable(edge.id) === false)
          continue
        const x = (nodeCenter(source).x + nodeCenter(target).x) / 2
        const y = (nodeCenter(source).y + nodeCenter(target).y) / 2
        if (x >= left && x <= right && y >= top && y <= bottom)
          hits.push(selectionKey('edge', edge.id))
      }
      onSelect(gesture.additive ? [...new Set([...selection, ...hits])] : hits)
      const selectedNodes = graph.nodes.filter((node) =>
        hits.includes(selectionKey('node', node.id)),
      )
      onSelectionDragStop?.(event, selectedNodes)
      onSelectionEnd?.(event)
    }
    if (
      gesture?.kind === 'drag' &&
      gesture.activated &&
      nodesById.has(gesture.anchorId)
    ) {
      const end = flowPoint(screenPoint(event, event.currentTarget), viewport)
      const moving = gesture.origins
      if (Math.hypot(end.x - gesture.start.x, end.y - gesture.start.y) > 2) {
        lastNodeDown.current = null
      }
      const groups = graph.nodes.filter(
        (n) => n.kind === 'group' && !moving.has(n.id),
      )
      let finalNodes = graph.nodes
      if (groups.length && !presentation) {
        const moved = moveNodes(graph.nodes, {
          origins: moving,
          anchorId: gesture.anchorId,
          delta: { x: end.x - gesture.start.x, y: end.y - gesture.start.y },
          zoom: viewport.zoom,
          snap,
          snapGrid,
          guides: alignmentGuides ?? (snap && !presentation),
          extent: nodeExtent,
          extentFor: getNodeExtent,
        })
        finalNodes = moved.nodes.map((n) => {
          if (
            !moving.has(n.id) ||
            n.kind === 'group' ||
            (n.parentId && moving.has(n.parentId))
          )
            return n
          const center = nodeCenter(n),
            parent = groups
              .filter(
                (g) =>
                  center.x >= g.x &&
                  center.x <= g.x + g.width &&
                  center.y >= g.y &&
                  center.y <= g.y + g.height,
              )
              .sort((a, b) => a.width * a.height - b.width * b.height)[0]
          return { ...n, parentId: parent?.id }
        })
        onChange({ ...graph, nodes: finalNodes })
      }
      onNodeDragStop?.(
        event,
        finalNodes.find((n) => n.id === gesture.anchorId)!,
        finalNodes.filter((n) => moving.has(n.id)),
      )
    }
    if (gesture?.kind === 'resize') {
      if (latestResize.current)
        gesture.onResizeEnd?.(event, latestResize.current)
      latestResize.current = null
    }
    if (gesture?.kind === 'connect' || gesture?.kind === 'reconnect') {
      const target = document
        .elementFromPoint?.(event.clientX, event.clientY)
        ?.closest<HTMLElement>(
          '[data-node-target],[data-node-source],[data-flow-handle]',
        )
      let targetNode =
        target?.closest('[data-graph-surface]') === canvasRef.current
          ? (target?.dataset.nodeTarget ??
            target?.dataset.nodeSource ??
            target?.dataset.nodeId)
          : undefined
      let targetHandle = target?.dataset.handleId ?? null
      let targetType = (target?.dataset.handleType ??
        (target?.dataset.nodeSource ? 'source' : 'target')) as
        'source' | 'target'
      if (!targetNode) {
        const point = flowPoint(
          screenPoint(event, event.currentTarget),
          viewport,
        )
        const radius =
          gesture.kind === 'reconnect' ? reconnectRadius : connectionRadius
        const fallbackHandles: CanvasHandle[] = graph.nodes
          .filter(
            (n) =>
              !nodesWithHandles.has(n.id) &&
              isNodeConnectable?.(n.id) !== false,
          )
          .flatMap((n) => [
            {
              nodeId: n.id,
              id: null,
              type: 'target' as const,
              position: 'left' as const,
              x: n.x,
              y: n.y + n.height / 2,
            },
            {
              nodeId: n.id,
              id: null,
              type: 'source' as const,
              position: 'right' as const,
              x: n.x + n.width,
              y: n.y + n.height / 2,
            },
          ])
        const nearest = [...handles, ...fallbackHandles]
          .map((handle) => ({
            handle,
            distance:
              Math.hypot(handle.x - point.x, handle.y - point.y) *
              viewport.zoom,
          }))
          .filter((entry) => entry.distance <= radius)
          .sort((a, b) => a.distance - b.distance)[0]?.handle
        if (nearest) {
          targetNode = nearest.nodeId
          targetHandle = nearest.id
          targetType = nearest.type
        }
      }
      let completed: CanvasConnection | null = null
      if (targetNode) {
        if (
          gesture.kind === 'connect' &&
          gesture.dragged &&
          targetNode !== gesture.source &&
          isConnectionDirectionValid(
            gesture.fromType,
            targetType,
            connectionMode,
          )
        ) {
          const connection =
            gesture.fromType === 'source'
              ? {
                  source: gesture.source,
                  target: targetNode,
                  sourceHandle: gesture.sourceHandle,
                  targetHandle,
                }
              : {
                  source: targetNode,
                  target: gesture.source,
                  sourceHandle: targetHandle,
                  targetHandle: gesture.sourceHandle,
                }
          const exists = graph.edges.some((edge) => {
            const meta = edgeHandles[edge.id]
            return (
              edge.source === connection.source &&
              edge.target === connection.target &&
              (meta?.sourceHandle ?? null) === connection.sourceHandle &&
              (meta?.targetHandle ?? null) === connection.targetHandle
            )
          })
          if (!exists) {
            completed = connection
            if (onHandleConnect) onHandleConnect(connection)
            else
              onChange({
                ...graph,
                edges: [
                  ...graph.edges,
                  {
                    id: 'edge-' + crypto.randomUUID(),
                    points: gesture.stroke?.slice(0, -1),
                    source: connection.source,
                    target: connection.target,
                    label: '',
                    type: 'bezier',
                  },
                ],
              })
          }
        } else if (gesture.kind === 'reconnect') {
          const current = graph.edges.find((edge) => edge.id === gesture.edgeId)
          if (current && onHandleReconnect) {
            const meta = edgeHandles[current.id]
            const connection = {
              source: gesture.end === 'source' ? targetNode : current.source,
              target: gesture.end === 'target' ? targetNode : current.target,
              sourceHandle:
                gesture.end === 'source'
                  ? targetHandle
                  : (meta?.sourceHandle ?? null),
              targetHandle:
                gesture.end === 'target'
                  ? targetHandle
                  : (meta?.targetHandle ?? null),
            }
            completed = connection
            onHandleReconnect(current.id, connection)
          } else
            onChange({
              ...graph,
              edges: graph.edges.map((edge) =>
                edge.id === gesture.edgeId
                  ? { ...edge, [gesture.end]: targetNode }
                  : edge,
              ),
            })
        }
        if (gesture.kind === 'connect' && gesture.dragged) {
          setConnectionSource(null)
          clickConnection.current = null
        }
      }
      if (gesture.kind === 'reconnect' || gesture.dragged)
        onConnectEnd?.(event, completed)
      if (gesture.kind === 'reconnect') {
        activeReconnect.current = null
        onReconnectEnd?.(event, gesture.edgeId, gesture.end, completed)
      }
    }
    setGesture(null)
    setGuides({})
    setMarquee(null)
    setConnectionPoint(null)
    setConnectionTarget(null)
    if (gesture?.kind === 'pan')
      onMoveEnd?.(viewportRef.current, event.nativeEvent)
  }

  const startConnection = (
    event: ReactPointerEvent,
    node: FlowNode,
    fromType: 'source' | 'target' = 'source',
  ) => {
    event.stopPropagation()
    const current = {
      x: fromType === 'source' ? node.x + node.width : node.x,
      y: node.y + node.height / 2,
    }
    setConnectionSource(node.id)
    clickConnection.current = {
      nodeId: node.id,
      handleId: null,
      type: fromType,
    }
    setConnectionPoint(current)
    setGesture({
      kind: 'connect',
      source: node.id,
      sourceHandle: null,
      fromType,
      start: current,
      dragged: false,
      stroke: freehandEdges && pressedKeys.current.has(' ') ? [] : undefined,
      current,
    })
    onConnectStart?.(event, node.id, null, fromType)
    surfaceRef.current?.setPointerCapture?.(event.pointerId)
  }

  const startControlPoint = (
    event: ReactPointerEvent,
    edgeId: string,
    pointIndex: number,
    points: Point[],
  ) => {
    event.stopPropagation()
    setGesture({ kind: 'control', edgeId, pointIndex, points })
    surfaceRef.current?.setPointerCapture?.(event.pointerId)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const pointerDown = (event: PointerEvent) => {
      const element = (event.target as HTMLElement).closest<HTMLElement>(
        '[data-flow-handle],[data-node-resize],[data-edge-reconnect]',
      )
      if (
        !element ||
        element.matches(':disabled') ||
        element.closest('[data-graph-surface]') !== canvas
      )
        return
      if (element.dataset.edgeReconnect !== undefined) {
        const edgeId = element.dataset.edgeId
        const end = element.dataset.edgeEnd as 'source' | 'target'
        if (!edgeId) return
        event.stopPropagation()
        activeReconnect.current = { edgeId, end }
        setGesture({
          kind: 'reconnect',
          edgeId,
          end,
          current: {
            x: Number(element.dataset.flowX),
            y: Number(element.dataset.flowY),
          },
        })
        onReconnectStart?.(event as unknown as ReactPointerEvent, edgeId, end)
        surfaceRef.current?.setPointerCapture?.(event.pointerId)
        return
      }
      const nodeId = element.dataset.nodeId
      if (!nodeId) return
      const node = nodesById.get(nodeId)
      if (!node) return
      if (element.dataset.nodeResize !== undefined) {
        event.stopPropagation()
        const config = (element as ResizeElement).__freeflowResize
        const initial = {
          x: node.x,
          y: node.y,
          width: node.width,
          height: node.height,
        }
        config?.onResizeStart?.(event, initial)
        latestResize.current = initial
        setGesture({
          kind: 'resize',
          start: flowPoint(screenPoint(event, canvas), viewportRef.current),
          node,
          minWidth: Number(element.dataset.minWidth ?? 10),
          minHeight: Number(element.dataset.minHeight ?? 10),
          maxWidth: Number(
            element.dataset.maxWidth ?? Number.POSITIVE_INFINITY,
          ),
          maxHeight: Number(
            element.dataset.maxHeight ?? Number.POSITIVE_INFINITY,
          ),
          position: config?.position ?? 'bottom-right',
          keepAspectRatio: config?.keepAspectRatio ?? false,
          shouldResize: config?.shouldResize,
          onResize: config?.onResize,
          onResizeEnd: config?.onResizeEnd,
        })
        surfaceRef.current?.setPointerCapture?.(event.pointerId)
        return
      }
      const handleType = element.dataset.handleType as 'source' | 'target'
      if (
        (handleType !== 'source' && connectionMode !== 'loose') ||
        effectiveLocked ||
        isNodeConnectable?.(nodeId) === false
      )
        return
      event.stopPropagation()
      const handle = handles.find(
        (candidate) =>
          candidate.nodeId === nodeId &&
          candidate.type === 'source' &&
          (candidate.id ?? '') === (element.dataset.handleId ?? ''),
      )
      const current = handle ?? {
        x: node.x + node.width,
        y: node.y + node.height / 2,
      }
      setConnectionSource(nodeId)
      clickConnection.current = {
        nodeId,
        handleId: element.dataset.handleId ?? null,
        type: handleType,
      }
      setConnectionPoint(current)
      setGesture({
        kind: 'connect',
        source: nodeId,
        sourceHandle: element.dataset.handleId ?? null,
        fromType: handleType,
        start: current,
        dragged: false,
        current,
      })
      onConnectStart?.(
        event,
        nodeId,
        element.dataset.handleId ?? null,
        handleType,
      )
      surfaceRef.current?.setPointerCapture?.(event.pointerId)
    }
    const click = (event: MouseEvent) => {
      if (!connectOnClick) return
      const element = (event.target as HTMLElement).closest<HTMLElement>(
        '[data-node-target],[data-flow-handle]',
      )
      const active = clickConnection.current
      if (
        !element ||
        !active ||
        element.closest('[data-graph-surface]') !== canvas
      )
        return
      const nodeId = element.dataset.nodeTarget ?? element.dataset.nodeId
      const handleId = element.dataset.handleId ?? null
      const type = (element.dataset.handleType ?? 'target') as
        'source' | 'target'
      if (!nodeId) return
      if (nodeId === active.nodeId) {
        onClickConnectStart?.(event, nodeId, active.handleId, active.type)
        return
      }
      if (
        connectionMode === 'strict' &&
        (active.type !== 'source' || type !== 'target')
      )
        return
      if (
        connectionMode === 'loose' &&
        active.type === 'target' &&
        type === 'target'
      )
        return
      const connection =
        active.type === 'source'
          ? {
              source: active.nodeId,
              target: nodeId,
              sourceHandle: active.handleId,
              targetHandle: handleId,
            }
          : {
              source: nodeId,
              target: active.nodeId,
              sourceHandle: handleId,
              targetHandle: active.handleId,
            }
      onHandleConnect?.(connection)
      if (!onHandleConnect)
        onChange({
          ...graph,
          edges: [
            ...graph.edges,
            {
              id: `edge-${connection.source}-${connection.target}-${Date.now()}`,
              source: connection.source,
              target: connection.target,
              label: '',
              type: 'bezier',
            },
          ],
        })
      clickConnection.current = null
      setConnectionSource(null)
      onClickConnectEnd?.(event, connection)
    }
    const pointerUp = (event: PointerEvent) => {
      const reconnect = activeReconnect.current
      if (!reconnect) return
      activeReconnect.current = null
      const target = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>('[data-node-target],[data-flow-handle]')
      let nodeId = target?.dataset.nodeTarget ?? target?.dataset.nodeId
      let handleId = target?.dataset.handleId ?? null
      if (!nodeId) {
        const point = flowPoint(screenPoint(event, canvas), viewportRef.current)
        const nearest = handles
          .map((handle) => ({
            handle,
            distance:
              Math.hypot(handle.x - point.x, handle.y - point.y) *
              viewportRef.current.zoom,
          }))
          .filter((entry) => entry.distance <= reconnectRadius)
          .sort((a, b) => a.distance - b.distance)[0]?.handle
        nodeId = nearest?.nodeId
        handleId = nearest?.id ?? null
      }
      const edge = graph.edges.find(
        (candidate) => candidate.id === reconnect.edgeId,
      )
      let connection: CanvasConnection | null = null
      if (edge && nodeId) {
        const meta = edgeHandles[edge.id]
        connection = {
          source: reconnect.end === 'source' ? nodeId : edge.source,
          target: reconnect.end === 'target' ? nodeId : edge.target,
          sourceHandle:
            reconnect.end === 'source'
              ? handleId
              : (meta?.sourceHandle ?? null),
          targetHandle:
            reconnect.end === 'target'
              ? handleId
              : (meta?.targetHandle ?? null),
        }
        onHandleReconnect?.(edge.id, connection)
      }
      onReconnectEnd?.(
        event as unknown as ReactPointerEvent,
        reconnect.edgeId,
        reconnect.end,
        connection,
      )
    }
    canvas.addEventListener('pointerdown', pointerDown)
    canvas.addEventListener('click', click)
    document.addEventListener('pointerup', pointerUp)
    return () => {
      canvas.removeEventListener('pointerdown', pointerDown)
      canvas.removeEventListener('click', click)
      document.removeEventListener('pointerup', pointerUp)
    }
  }, [
    handles,
    connectionMode,
    connectOnClick,
    dragThreshold,
    getNodeDragHandle,
    isNodeConnectable,
    effectiveLocked,
    isNodeDraggable,
    isNodeSelectable,
    nodesById,
    noDragClassName,
    onConnectStart,
    onClickConnectEnd,
    onClickConnectStart,
    onHandleConnect,
    onHandleReconnect,
    onReconnectStart,
    onReconnectEnd,
    reconnectRadius,
    edgeHandles,
    onChange,
    graph,
    onSelect,
    selection,
  ])

  const deleteElements = async (nodeIds: string[], edgeIds: string[]) => {
    const { nodes, edges } = collectDeletions(graph, nodeIds, edgeIds, {
      isNodeDeletable,
      isEdgeDeletable,
      includeConnectedEdges: false,
    })
    if (nodes.length === 0 && edges.length === 0) return
    const commit = (approved: { nodes: FlowNode[]; edges: FlowEdge[] }) => {
      const deletedNodes = new Set(approved.nodes.map((node) => node.id))
      const deletedEdges = new Set(approved.edges.map((edge) => edge.id))
      if (deletedNodes.size === 0 && deletedEdges.size === 0) return
      onChange({
        nodes: graph.nodes.filter((node) => !deletedNodes.has(node.id)),
        edges: graph.edges.filter(
          (edge) =>
            !deletedEdges.has(edge.id) &&
            !deletedNodes.has(edge.source) &&
            !deletedNodes.has(edge.target),
        ),
      })
      onSelect([])
    }
    if (!onBeforeDelete) {
      commit({ nodes, edges })
      return
    }
    const before = await onBeforeDelete({ nodes, edges })
    if (before === false) return
    commit(before === true ? { nodes, edges } : before)
  }

  const deleteSelection = async () => {
    if (selection.length === 0) return
    const ids = new Set(selection)
    const nodeIds = graph.nodes
      .filter((node) => ids.has(selectionKey('node', node.id)))
      .map((node) => node.id)
    const edgeIds = graph.edges
      .filter((edge) => ids.has(selectionKey('edge', edge.id)))
      .map((edge) => edge.id)
    await deleteElements(nodeIds, edgeIds)
  }

  const fit = useCallback(() => {
    const canvas = canvasRef.current
    if (canvas)
      setCanvasViewport(
        fitViewport(
          graph.nodes,
          canvas.clientWidth,
          canvas.clientHeight,
          minZoom,
          fitZoomLimit,
        ),
      )
  }, [graph.nodes, fitZoomLimit, minZoom, setCanvasViewport])

  const fitRef = useRef(fit)
  const setViewportActionRef = useRef(setCanvasViewport)
  useLayoutEffect(() => {
    fitRef.current = fit
    setViewportActionRef.current = setCanvasViewport
  })

  useLayoutEffect(() => {
    if (!onCanvasReady) return
    onCanvasReady({
      fitView: () => fitRef.current(),
      setViewport: (next) => setViewportActionRef.current(next),
      getViewport: () => viewportRef.current,
    })
  }, [onCanvasReady])

  const canPanOnDrag =
    tool === 'pan' ||
    (tool === 'select' &&
      !selectionOnDrag &&
      (Array.isArray(panOnDrag) ? panOnDrag.includes(0) : Boolean(panOnDrag)))

  return (
    <section
      ref={canvasRef}
      data-graph-surface=""
      className={
        shared
          ? 'ff-world-graph'
          : `flow-canvas flow-canvas--${tool}${canPanOnDrag ? ' flow-canvas--pannable' : ''}${gesture?.kind === 'pan' ? ' flow-canvas--panning' : ''}`
      }
      data-dragging={gesture?.kind === 'drag' ? 'true' : undefined}
      onWheel={shared ? undefined : handleWheel}
      aria-label={shared ? 'Diagram elements' : 'Workflow canvas'}
    >
      {!shared && showBackground && (
        <div
          className="flow-canvas__grid"
          style={{
            backgroundPosition: `${viewport.x}px ${viewport.y}px`,
            backgroundSize: `${snapGrid[0] * viewport.zoom}px ${snapGrid[1] * viewport.zoom}px`,
          }}
        />
      )}
      <button
        ref={surfaceRef}
        data-graph-hit=""
        type="button"
        className={
          shared ? 'ff-world-hit' : 'flow-canvas__surface freeflow__pane'
        }
        aria-label="Canvas interaction surface"
        onPointerDown={startCanvasGesture}
        onPointerMove={moveGesture}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
        onMouseEnter={(event) => onPaneMouseEnter?.(event)}
        onMouseMove={(event) => onPaneMouseMove?.(event)}
        onMouseLeave={(event) => onPaneMouseLeave?.(event)}
        onClick={(event) => onPaneClick?.(event)}
        onContextMenu={(event) => {
          const selectedNodes = graph.nodes.filter((node) =>
            selection.includes(selectionKey('node', node.id)),
          )
          if (selectedNodes.length)
            onSelectionContextMenu?.(event, selectedNodes)
          else onPaneContextMenu?.(event)
          if (!contextMenu || event.defaultPrevented) return
          event.preventDefault()
          setMenu({
            type: 'pane',
            id: '',
            x: event.clientX,
            y: event.clientY,
          })
        }}
        onDoubleClick={(event) => {
          if (shared || !zoomOnDoubleClick) return
          onMoveStart?.(viewport, event.nativeEvent)
          updateZoom(viewport.zoom * 1.2, undefined, event.nativeEvent)
          onMoveEnd?.(viewportRef.current, event.nativeEvent)
        }}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('application/freeflow-kind'))
            event.preventDefault()
        }}
        onDrop={(event) => {
          const kind = event.dataTransfer.getData('application/freeflow-kind')
          if (!kind || !canvasRef.current || !onPaletteDrop) return
          event.preventDefault()
          const point = flowPoint(
            screenPoint(event, canvasRef.current),
            viewport,
          )
          onPaletteDrop(kind, point.x, point.y)
        }}
        onKeyDown={(event) => {
          if (presentation && !presentation.keyboardEnabled) return
          const deleteKeys =
            deleteKeyCode === null
              ? []
              : Array.isArray(deleteKeyCode)
                ? deleteKeyCode
                : [deleteKeyCode]
          if (deleteKeys.includes(event.key)) void deleteSelection()
          if (event.key === 'Escape') {
            setConnectionSource(null)
            setEditingEdge(null)
            onSelect([])
          }
          if (event.key === 'Tab' && graph.nodes.length) {
            event.preventDefault()
            const current = graph.nodes.findIndex((node) =>
              selection.includes(selectionKey('node', node.id)),
            )
            const offset = event.shiftKey ? -1 : 1
            const index =
              (current + offset + graph.nodes.length) % graph.nodes.length
            onSelect([selectionKey('node', graph.nodes[index].id)])
          }
          if (
            ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(
              event.key,
            ) &&
            selection.length
          ) {
            event.preventDefault()
            const xDistance = event.shiftKey ? snapGrid[0] : 1
            const yDistance = event.shiftKey ? snapGrid[1] : 1
            const dx =
              event.key === 'ArrowLeft'
                ? -xDistance
                : event.key === 'ArrowRight'
                  ? xDistance
                  : 0
            const dy =
              event.key === 'ArrowUp'
                ? -yDistance
                : event.key === 'ArrowDown'
                  ? yDistance
                  : 0
            const selected = new Set(selection)
            onChange({
              ...graph,
              nodes: graph.nodes.map((node) =>
                selected.has(selectionKey('node', node.id))
                  ? { ...node, x: node.x + dx, y: node.y + dy }
                  : node,
              ),
            })
          }
        }}
      />
      <div
        className={
          shared ? 'ff-world-geometry' : 'flow-canvas__scene freeflow__viewport'
        }
        style={{
          transformOrigin: '0 0',
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        }}
      >
        <svg className="flow-canvas__edges" aria-label="Connections">
          <defs>
            <marker
              id={arrowMarkerId}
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
          </defs>
          {graph.edges
            .filter((e) => !presentation || presentation.showEdge(e.id))
            .map((edge) => {
              const source = nodesById.get(edge.source)
              const target = nodesById.get(edge.target)
              if (!source || !target) return null
              const { sourceHandle, targetHandle } = endpointsByEdge.get(
                edge.id,
              )!
              const start = sourceHandle ?? {
                x: source.x + source.width,
                y: source.y + source.height / 2,
                position: 'right' as const,
              }
              const end = targetHandle ?? {
                x: target.x,
                y: target.y + target.height / 2,
                position: 'left' as const,
              }
              const endpoints = edgeEndpoints(
                start,
                end,
                start.position,
                end.position,
              )
              const custom = presentation?.edgeGeometry(edge.id, endpoints)
              const defaultPath =
                custom?.[0] ??
                routePath(
                  edgeRoute(
                    edge,
                    source,
                    target,
                    graph.nodes,
                    start,
                    end,
                    start.position,
                    end.position,
                  ),
                )
              const defaultMiddle = {
                x: custom?.[1] ?? (start.x + end.x) / 2,
                y: custom?.[2] ?? (start.y + end.y) / 2,
              }
              const baseGeometry: CanvasEdgeGeometry = {
                ...endpoints,
                path: defaultPath,
                labelX: defaultMiddle.x,
                labelY: defaultMiddle.y,
                markerId: arrowMarkerId,
              }
              const geometry =
                  resolveEdgeGeometry?.(edge, baseGeometry) ?? baseGeometry,
                path = geometry.path,
                middle = { x: geometry.labelX, y: geometry.labelY }
              const controlPoints =
                edge.points !== undefined ? edge.points : [middle]
              const customEdge = renderEdge?.(edge, geometry)
              return (
                <g
                  key={edge.id}
                  {...presentation?.edgeAttrs(edge.id)}
                  data-id={edge.id}
                  className={`freeflow__edge ${presentation?.edgeAttrs(edge.id).className ?? ''} ${selection.includes(selectionKey('edge', edge.id)) ? 'is-selected selected' : ''}`}
                >
                  <path
                    style={{
                      strokeWidth: presentation?.edgeInteractionWidth(edge.id),
                    }}
                    className="flow-edge__hit freeflow__edge-interaction"
                    d={path}
                    onClick={(event) => {
                      onEdgeClick?.(event, edge)
                      if (effectiveEdgeSelectable(edge.id) === false) return
                      surfaceRef.current?.focus({ preventScroll: true })
                      onSelect([selectionKey('edge', edge.id)])
                    }}
                    onDoubleClick={(event) => onEdgeDoubleClick?.(event, edge)}
                    onContextMenu={(event) => {
                      onEdgeContextMenu?.(event, edge)
                      if (!contextMenu) return
                      event.preventDefault()
                      setMenu({
                        type: 'edge',
                        id: edge.id,
                        x: event.clientX,
                        y: event.clientY,
                      })
                      onSelect([selectionKey('edge', edge.id)])
                    }}
                  />
                  {selection.includes(selectionKey('edge', edge.id)) &&
                    !presentation &&
                    controlPoints.map((point, index) => (
                      <circle
                        key={`${edge.id}-${index}`}
                        className="flow-edge__control"
                        cx={point.x}
                        cy={point.y}
                        r="5"
                        onPointerDown={(event) => {
                          onControlPointSelect?.(edge.id, index)
                          startControlPoint(
                            event,
                            edge.id,
                            index,
                            controlPoints,
                          )
                        }}
                        onDoubleClick={(event) => {
                          event.stopPropagation()
                          onControlPointRemove?.(edge.id, index)
                        }}
                        onContextMenu={(event) => {
                          if (!onControlPointRemove) return
                          event.preventDefault()
                          event.stopPropagation()
                          onControlPointRemove(edge.id, index)
                        }}
                      />
                    ))}
                  {customEdge ?? (
                    <path
                      className={
                        shared
                          ? 'flow-edge freeflow__edge-path freeflow__edge-path--animated'
                          : 'flow-edge freeflow__edge-path'
                      }
                      d={path}
                      markerEnd={`url(#${arrowMarkerId})`}
                    />
                  )}
                  {customEdge == null &&
                    (editingEdge === edge.id ? (
                      <foreignObject
                        x={middle.x - 62}
                        y={middle.y - 17}
                        width="124"
                        height="34"
                      >
                        <input
                          className="flow-edge__input"
                          aria-label="Edge label"
                          value={edge.label}
                          onChange={(event) =>
                            onChange({
                              ...graph,
                              edges: graph.edges.map((candidate) =>
                                candidate.id === edge.id
                                  ? { ...candidate, label: event.target.value }
                                  : candidate,
                              ),
                            })
                          }
                          onBlur={() => setEditingEdge(null)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') setEditingEdge(null)
                          }}
                        />
                      </foreignObject>
                    ) : (
                      edge.label && (
                        <EdgeText
                          className="flow-edge__editable"
                          x={middle.x}
                          y={middle.y}
                          label={edge.label}
                          onDoubleClick={() => setEditingEdge(edge.id)}
                        />
                      )
                    ))}
                </g>
              )
            })}
          <g
            className="freeflow__connection"
            style={connectionLineContainerStyle}
          >
            {connectionStart &&
              connectionPoint &&
              (gesture?.kind === 'connect' && gesture.stroke ? (
                <polyline
                  className="flow-edge flow-edge--preview"
                  points={[gesture.start, ...gesture.stroke, connectionPoint]
                    .map((p) => p.x + ',' + p.y)
                    .join(' ')}
                />
              ) : renderConnectionLine ? (
                renderConnectionLine({
                  source: connectionStart.id,
                  sourceHandle:
                    gesture?.kind === 'connect' ? gesture.sourceHandle : null,
                  fromX:
                    activeConnectionHandle?.x ??
                    connectionStart.x + connectionStart.width,
                  fromY:
                    activeConnectionHandle?.y ??
                    connectionStart.y + connectionStart.height / 2,
                  toX: connectionPoint.x,
                  toY: connectionPoint.y,
                  fromPosition: activeConnectionHandle?.position ?? 'right',
                  path: previewPath(
                    connectionLineType,
                    {
                      x:
                        activeConnectionHandle?.x ??
                        connectionStart.x + connectionStart.width,
                      y:
                        activeConnectionHandle?.y ??
                        connectionStart.y + connectionStart.height / 2,
                    },
                    connectionPoint,
                    activeConnectionHandle?.position ?? 'right',
                    connectionTarget?.handle.position,
                  ),
                })
              ) : (
                <path
                  className="flow-edge flow-edge--preview freeflow__connection-path"
                  style={connectionLineStyle}
                  d={previewPath(
                    connectionLineType,
                    {
                      x:
                        activeConnectionHandle?.x ??
                        connectionStart.x + connectionStart.width,
                      y:
                        activeConnectionHandle?.y ??
                        connectionStart.y + connectionStart.height / 2,
                    },
                    connectionPoint,
                    activeConnectionHandle?.position ?? 'right',
                    connectionTarget?.handle.position,
                  )}
                />
              ))}
          </g>
          {gesture?.kind === 'reconnect' && (
            <circle
              className="flow-edge__endpoint is-active"
              cx={gesture.current.x}
              cy={gesture.current.y}
              r="7"
            />
          )}
        </svg>

        {marquee && (
          <span
            className="flow-marquee"
            style={{
              left: Math.min(marquee.start.x, marquee.end.x),
              top: Math.min(marquee.start.y, marquee.end.y),
              width: Math.abs(marquee.end.x - marquee.start.x),
              height: Math.abs(marquee.end.y - marquee.start.y),
            }}
          />
        )}

        {guides.x !== undefined && (
          <span
            className="flow-guide flow-guide--vertical"
            style={{ left: guides.x }}
          />
        )}
        {guides.y !== undefined && (
          <span
            className="flow-guide flow-guide--horizontal"
            style={{ top: guides.y }}
          />
        )}

        {graph.nodes
          .filter((n) => !presentation || presentation.showNode(n.id))
          .map((node) => (
            <ConnectedPortsContext.Provider
              key={node.id}
              value={connectedPorts.get(node.id)}
            >
              <fieldset
                {...presentation?.nodeAttrs(node.id)}
                onPointerDown={(event) => startNodeDrag(event, node)}
                data-canvas-node={node.id}
                data-id={node.id}
                data-graph-role={nodeRoles.get(node.id)}
                className={`${presentation?.nodeAttrs(node.id).className ?? ''} flow-node flow-node--${node.kind} freeflow__node freeflow__node-${node.kind} ${selection.includes(selectionKey('node', node.id)) ? 'is-selected selected' : ''} ${gesture?.kind === 'drag' && gesture.origins.has(node.id) ? 'is-dragging dragging' : ''}`}
                style={
                  {
                    ...presentation?.nodeAttrs(node.id).style,
                    left: node.x,
                    top: node.y,
                    width: node.width,
                    height: node.height,
                    '--node-accent': node.color,
                  } as CSSProperties
                }
                aria-label={
                  presentation?.nodeAttrs(node.id)['aria-label'] ??
                  `${node.label} node`
                }
              >
                <button
                  type="button"
                  className="flow-node__body"
                  tabIndex={presentation ? -1 : undefined}
                  aria-label={`Select ${node.label} node`}
                  onPointerDown={(event) => startNodeDrag(event, node)}
                  onDoubleClick={(event) => onNodeDoubleClick?.(event, node)}
                  onClick={(event) => onNodeClick?.(event, node)}
                  onContextMenu={(event) => {
                    onNodeContextMenu?.(event, node)
                    if (!contextMenu) return
                    event.preventDefault()
                    setMenu({
                      type: 'node',
                      id: node.id,
                      x: event.clientX,
                      y: event.clientY,
                    })
                    onSelect([selectionKey('node', node.id)])
                  }}
                />
                {!nodesWithHandles.has(node.id) &&
                  (handles.length === 0 ||
                    handles.some(
                      (handle) =>
                        handle.nodeId === node.id && handle.type === 'target',
                    )) &&
                  isNodeConnectable?.(node.id) !== false && (
                    <ConnectorButton
                      data-handle-type="target"
                      type="button"
                      className="flow-handle flow-handle--target freeflow__handle freeflow__handle-target"
                      disabled={effectiveLocked}
                      style={defaultHandleStyle(
                        handles.find(
                          (handle) =>
                            handle.nodeId === node.id &&
                            handle.type === 'target',
                        )?.position ?? 'left',
                      )}
                      data-node-target={node.id}
                      aria-label={`Connect to ${node.label}`}
                      onPointerDown={(event) => {
                        if (
                          clickConnection.current &&
                          clickConnection.current.nodeId !== node.id
                        ) {
                          event.stopPropagation()
                          return
                        }
                        startConnection(event, node, 'target')
                      }}
                    />
                  )}
                <div className="flow-node__visual">
                  {renderNode?.(node) ??
                    (node.kind === 'drawing' && node.stroke ? (
                      <svg
                        className="flow-node__drawing"
                        viewBox={`0 0 ${node.width} ${node.height}`}
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <path
                          d={strokePath(
                            node.stroke.map((p) => ({
                              ...p,
                              x: p.x * node.width,
                              y: p.y * node.height,
                            })),
                          )}
                        />
                      </svg>
                    ) : node.kind === 'rectangle' ? (
                      <div
                        className="flow-node__rectangle"
                        aria-label={node.label}
                      />
                    ) : (
                      <>
                        <div className="flow-node__icon" aria-hidden="true">
                          <Icon name={nodeIcon(node.kind)} size={17} />
                        </div>
                        <div className="flow-node__content">
                          <strong>{node.label}</strong>
                          <span>{node.kind}</span>
                        </div>
                      </>
                    ))}
                </div>
                {!nodesWithHandles.has(node.id) &&
                  (handles.length === 0 ||
                    handles.some(
                      (handle) =>
                        handle.nodeId === node.id && handle.type === 'source',
                    )) &&
                  isNodeConnectable?.(node.id) !== false && (
                    <ConnectorButton
                      data-handle-type="source"
                      type="button"
                      className={`flow-handle flow-handle--source freeflow__handle freeflow__handle-source ${connectionSource === node.id ? 'is-active' : ''}`}
                      style={defaultHandleStyle(
                        handles.find(
                          (handle) =>
                            handle.nodeId === node.id &&
                            handle.type === 'source',
                        )?.position ?? 'right',
                      )}
                      data-node-source={node.id}
                      disabled={effectiveLocked}
                      aria-label={`Connect from ${node.label}`}
                      onPointerDown={(event) => startConnection(event, node)}
                    />
                  )}
                {showNodeResizeControls &&
                  selection.includes(selectionKey('node', node.id)) && (
                    <button
                      type="button"
                      className="flow-node__resize"
                      aria-label={`Resize ${node.label}`}
                      onPointerDown={(event) => startResize(event, node)}
                    />
                  )}
              </fieldset>
            </ConnectedPortsContext.Provider>
          ))}
        <svg
          className="flow-canvas__reconnect-overlay"
          aria-label="Reconnect controls"
        >
          {graph.edges
            .filter(
              (edge) =>
                selection.includes(selectionKey('edge', edge.id)) &&
                (!presentation || presentation.showEdge(edge.id)),
            )
            .map((edge) => {
              const source = nodesById.get(edge.source)
              const target = nodesById.get(edge.target)
              if (!source || !target) return null
              const { sourceHandle, targetHandle } = endpointsByEdge.get(
                edge.id,
              )!
              const start = sourceHandle ?? {
                x: source.x + source.width,
                y: source.y + source.height / 2,
              }
              const end = targetHandle ?? {
                x: target.x,
                y: target.y + target.height / 2,
              }
              const outside = (
                point: Point,
                side: CanvasHandle['position'],
              ) => ({
                x:
                  point.x + (side === 'left' ? -10 : side === 'right' ? 10 : 0),
                y:
                  point.y + (side === 'top' ? -10 : side === 'bottom' ? 10 : 0),
              })
              const sourceControl = outside(
                  start,
                  sourceHandle?.position ?? 'right',
                ),
                targetControl = outside(end, targetHandle?.position ?? 'left')
              return (
                <g
                  key={edge.id}
                  data-id={edge.id}
                  className="freeflow__edge freeflow__edge-reconnect-overlay selected"
                >
                  <circle
                    className="flow-edge__endpoint freeflow__edge-updater freeflow__edge-updater-source"
                    data-edge-reconnect=""
                    data-edge-id={edge.id}
                    data-edge-end="source"
                    data-flow-x={start.x}
                    data-flow-y={start.y}
                    style={{
                      display:
                        presentation &&
                        !presentation.edgeReconnectable(edge.id, 'source')
                          ? 'none'
                          : undefined,
                    }}
                    cx={sourceControl.x}
                    cy={sourceControl.y}
                    r="6"
                  />
                  <circle
                    className="flow-edge__endpoint freeflow__edge-updater freeflow__edge-updater-target"
                    data-edge-reconnect=""
                    data-edge-id={edge.id}
                    data-edge-end="target"
                    data-flow-x={end.x}
                    data-flow-y={end.y}
                    style={{
                      display:
                        presentation &&
                        !presentation.edgeReconnectable(edge.id, 'target')
                          ? 'none'
                          : undefined,
                    }}
                    cx={targetControl.x}
                    cy={targetControl.y}
                    r="6"
                  />
                </g>
              )
            })}
        </svg>
        {presentation && (
          <>
            <div className="freeflow__edge-label-renderer" />
            <div className="freeflow__viewport-portal" />
          </>
        )}
      </div>

      {tool !== 'select' && tool !== 'pan' && (
        <Whiteboard
          tool={tool}
          lassoMode={lassoMode}
          graph={graph}
          viewport={viewport}
          onSelect={onSelect}
          onChange={onChange}
        />
      )}

      {menu && (
        <div
          className="flow-context-menu"
          role="menu"
          aria-label={`${menu.type} actions`}
          style={{ left: menu.x, top: menu.y }}
        >
          {menu.type === 'pane' ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (graph.nodes.length) {
                    void import('../../layout/graphLayout').then(
                      ({ layoutGraph }) => {
                        const arranged = layoutGraph(graph, {
                          mode: 'ranked',
                          direction: 'left-to-right',
                          origin: { x: 0, y: 0 },
                          nodeGap: 60,
                          rankGap: 80,
                        })
                        onChange(arranged)
                        const canvas = canvasRef.current
                        if (
                          canvas &&
                          canvas.clientWidth > 0 &&
                          canvas.clientHeight > 0
                        ) {
                          setCanvasViewport(
                            fitViewport(
                              arranged.nodes,
                              canvas.clientWidth,
                              canvas.clientHeight,
                              minZoom,
                              fitZoomLimit,
                            ),
                          )
                        }
                      },
                    )
                  }
                  setMenu(null)
                }}
              >
                Auto arrange
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const canvas = canvasRef.current
                  if (
                    canvas &&
                    canvas.clientWidth > 0 &&
                    canvas.clientHeight > 0
                  ) {
                    setCanvasViewport(
                      fitViewport(
                        graph.nodes,
                        canvas.clientWidth,
                        canvas.clientHeight,
                        minZoom,
                        fitZoomLimit,
                      ),
                    )
                  }
                  setMenu(null)
                }}
              >
                Fit view
              </button>
            </>
          ) : (
            <>
              {menu.type === 'node' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const node = nodesById.get(menu.id)
                    if (node) {
                      const id = `${node.id}-copy-${Date.now()}`
                      onChange({
                        ...graph,
                        nodes: [
                          ...graph.nodes,
                          {
                            ...node,
                            id,
                            x: node.x + 24,
                            y: node.y + 24,
                            parentId: undefined,
                          },
                        ],
                      })
                      onSelect([selectionKey('node', id)])
                    }
                    setMenu(null)
                  }}
                >
                  Duplicate
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = menu
                  setMenu(null)
                  if (target.type === 'node') {
                    void deleteElements([target.id], [])
                  } else if (target.type === 'edge') {
                    void deleteElements([], [target.id])
                  }
                }}
              >
                Delete
              </button>
            </>
          )}
        </div>
      )}

      {!shared && showControls && (
        <CanvasControls
          zoom={viewport.zoom}
          minZoom={gestureMinZoom}
          maxZoom={maxZoom}
          locked={effectiveLocked}
          onZoom={(factor) => updateZoom(viewport.zoom * factor)}
          onFit={fit}
          onToggle={toggleLock}
        />
      )}
      {!shared && showMiniMap && (
        <button
          type="button"
          className="flow-minimap"
          aria-label="Minimap"
          onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect()
            const world = {
              x:
                minimapBounds.left +
                ((event.clientX - bounds.left) / bounds.width) *
                  minimapBounds.width,
              y:
                minimapBounds.top +
                ((event.clientY - bounds.top) / bounds.height) *
                  minimapBounds.height,
            }
            const canvas = canvasRef.current
            if (canvas)
              setCanvasViewport((current) => ({
                ...current,
                x: canvas.clientWidth / 2 - world.x * current.zoom,
                y: canvas.clientHeight / 2 - world.y * current.zoom,
              }))
          }}
        >
          {graph.nodes.map((node) => (
            <span
              key={node.id}
              style={{
                left: `${((node.x - minimapBounds.left) / minimapBounds.width) * 100}%`,
                top: `${((node.y - minimapBounds.top) / minimapBounds.height) * 100}%`,
                width: `${Math.max((node.width / minimapBounds.width) * 100, 4)}%`,
                height: `${Math.max((node.height / minimapBounds.height) * 100, 5)}%`,
                background: node.color,
              }}
            />
          ))}
        </button>
      )}
    </section>
  )
}

export default Canvas
