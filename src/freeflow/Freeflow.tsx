import { SharedDiagram, diagramScale } from './canvas/sharedDiagram'
import {
  forwardRef,
  type ForwardedRef,
  type ReactElement,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useId,
  useImperativeHandle,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from 'react'
import Canvas, {
  type CanvasEdgeGeometry,
  type CanvasHandle,
  type CanvasInteractionState,
} from './canvas/Canvas'
import type { FlowNode, Graph } from './canvas/model'
import { ContextMenu, type ContextMenuTarget } from './ContextMenu'
import {
  htmlProps,
  intersectsViewport,
  type Presentation,
  type CanvasPresentation,
} from './presentation'
import { Panel } from './components'
import { EdgeLabel } from './EdgeText'
import { FreeflowThemeScope } from './themes/context'
import { themeStyleVariables, useFreeflowTheme } from './themes/themeContext'
import { defaultThemeRegistry } from './themes/presets'
import type { ThemeRegistry } from './themes/registry'
import type { FreeflowTheme } from './themes/types'
import './themes/themes.css'
import { edgeLabelOptions } from './edgeLabelOptions'
import { useMeasurements } from './useMeasurements'
import { EdgeMarkerDefinition } from './edgeMarkers'
import {
  getBezierPath,
  getSmoothStepPath,
  getSimpleBezierPath,
  getStraightPath,
} from './paths'
import FreeflowProvider from './FreeflowProvider'
import {
  FlowContext,
  useNodes,
  useEdges,
  useFreeflowStoreApi,
  useViewport,
  useStore,
  type Camera,
} from './store'
import { useFreeflow, type FreeflowInstance } from './instance'
import { NodeChangeset, EdgeChangeset } from './changeset'
import { deleteFlowElements } from './deletion'
import {
  isNodeConnectable,
  isNodeDraggable,
  resolveSelectedNodes,
} from './interactionPolicy'
import { addEdge } from './utils'
import {
  ConnectionLineType,
  type Connection,
  type Node,
  type Edge,
  type EdgeChange,
  type NodeChange,
  type Viewport,
  type CoordinateExtent,
  type KeyCode,
  type NodeOrigin,
} from './types'
import { EdgeRuntimeProvider, NodeRuntimeProvider } from './nodeComponents'

function markerUrl(marker: Edge['markerEnd'], id: string) {
  if (!marker) return undefined
  if (typeof marker === 'string')
    return marker.startsWith('url(') ? marker : 'url(#' + marker + ')'
  return 'url(#' + id + ')'
}

function attachRoot(
  store: ReturnType<typeof useFreeflowStoreApi>,
  root: HTMLElement | null,
) {
  store.root = root
}

function attachCamera(
  store: ReturnType<typeof useFreeflowStoreApi>,
  camera: Camera,
) {
  store.camera = camera
}
function attachControlled(
  store: ReturnType<typeof useFreeflowStoreApi>,
  nodes: boolean,
  edges: boolean,
) {
  store.controlledNodes = nodes
  store.controlledEdges = edges
}
function attachDeleteHooks(
  store: ReturnType<typeof useFreeflowStoreApi>,
  hooks: ReturnType<typeof useFreeflowStoreApi>['deleteHooks'],
) {
  store.deleteHooks = hooks
}
export type NodeProps<N extends Node = Node> = {
  id: N['id']
  data: N['data']
  type: NonNullable<N['type']>
  selected: boolean
  dragging: boolean
  draggable: boolean
  selectable: boolean
  deletable: boolean
  zIndex: number
  width: number
  height: number
  parentId?: N['parentId']
  sourcePosition?: N['sourcePosition']
  targetPosition?: N['targetPosition']
  dragHandle?: N['dragHandle']
  positionAbsoluteX: number
  positionAbsoluteY: number
  isConnectable: boolean
}
export type EdgeProps<E extends Edge = Edge> =
  import('./types').EdgeLabelStyleOptions & {
    id: string
    type?: E['type']
    sourceHandleId?: string | null
    targetHandleId?: string | null
    interactionWidth?: number
    deletable?: boolean
    selectable?: boolean
    pathOptions?: E['pathOptions']
    source: string
    target: string
    sourceX: number
    sourceY: number
    targetX: number
    targetY: number
    sourcePosition: import('./types').Position
    targetPosition: import('./types').Position
    data: E['data']
    selected: boolean
    animated: boolean
    style?: CSSProperties
    label?: ReactNode
    markerStart?: string
    markerEnd?: string
  }
export type ConnectionLineComponentProps<N extends Node = Node> = {
  defaultMarkerColor?: string | null
  edgesReconnectable?: boolean
  connectionLineContainerStyle?: CSSProperties
  connectionLineStyle?: CSSProperties
  connectionLineType: ConnectionLineType
  fromNode: N
  fromX: number
  fromY: number
  toX: number
  toY: number
  fromPosition: import('./types').Position
  connectionStatus: 'valid' | 'invalid' | null
  toNode: N | null
  pointer: { x: number; y: number }
}
export interface FreeflowProps<
  N extends Node = Node,
  E extends Edge = Edge,
> extends Presentation<N, E> {
  nodes?: N[]
  edges?: E[]
  defaultNodes?: N[]
  defaultEdges?: E[]
  onNodesChange?: (changes: NodeChangeset<N>) => void
  onEdgesChange?: (changes: EdgeChangeset<E>) => void
  onConnect?: (connection: Connection) => void
  onReconnect?: (old: E, connection: Connection) => void
  onReconnectStart?: (
    event: import('react').PointerEvent,
    edge: E,
    handleType: 'source' | 'target',
  ) => void
  onReconnectEnd?: (
    event: import('react').PointerEvent,
    edge: E,
    handleType: 'source' | 'target',
    connection: Connection | null,
  ) => void
  isValidConnection?: (connection: Connection) => boolean
  nodeTypes?: Record<string, ComponentType<NodeProps<N>>>
  edgeTypes?: Record<string, ComponentType<EdgeProps<E>>>
  defaultEdgeOptions?: Partial<E>
  connectionLineType?: ConnectionLineType
  defaultMarkerColor?: string | null
  edgesReconnectable?: boolean
  connectionLineContainerStyle?: CSSProperties
  connectionLineStyle?: CSSProperties
  connectionLineComponent?: ComponentType<ConnectionLineComponentProps<N>>
  connectionMode?: 'strict' | 'loose'
  children?: ReactNode
  style?: CSSProperties
  className?: string
  fitView?: boolean
  snapToGrid?: boolean
  snapGrid?: [number, number]
  defaultViewport?: Viewport
  viewport?: Viewport
  onViewportChange?: (viewport: Viewport) => void
  onInit?: (instance: FreeflowInstance<N, E>) => void
  onSelectionChange?: (selection: { nodes: N[]; edges: E[] }) => void
  nodesDraggable?: boolean
  nodesConnectable?: boolean
  elementsSelectable?: boolean
  onNodeContextMenu?: (event: import('react').MouseEvent, node: N) => void
  onEdgeContextMenu?: (event: import('react').MouseEvent, edge: E) => void
  onNodeClick?: (event: import('react').MouseEvent, node: N) => void
  onNodeDoubleClick?: (event: import('react').MouseEvent, node: N) => void
  onEdgeClick?: (event: import('react').MouseEvent, edge: E) => void
  onEdgeDoubleClick?: (event: import('react').MouseEvent, edge: E) => void
  minZoom?: number
  maxZoom?: number
  nodeOrigin?: NodeOrigin
  nodeExtent?: CoordinateExtent
  translateExtent?: CoordinateExtent
  panOnDrag?: boolean | number[]
  panOnScroll?: boolean
  zoomOnScroll?: boolean
  zoomOnDoubleClick?: boolean
  zoomOnPinch?: boolean
  preventScrolling?: boolean
  selectionOnDrag?: boolean
  selectNodesOnDrag?: boolean
  selectionKeyCode?: KeyCode | null
  panActivationKeyCode?: KeyCode | null
  zoomActivationKeyCode?: KeyCode | null
  panOnScrollMode?: 'free' | 'vertical' | 'horizontal'
  panOnScrollSpeed?: number
  selectionMode?: 'partial' | 'full'
  deleteKeyCode?: KeyCode | null
  multiSelectionKeyCode?: KeyCode
  nodeDragThreshold?: number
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
  onPaneClick?: (event: import('react').MouseEvent) => void
  onPaneContextMenu?: (event: import('react').MouseEvent) => void
  onNodeDragStart?: (
    event: import('react').PointerEvent,
    node: N,
    nodes: N[],
  ) => void
  onNodeDrag?: (
    event: import('react').PointerEvent,
    node: N,
    nodes: N[],
  ) => void
  onNodeDragStop?: (
    event: import('react').PointerEvent,
    node: N,
    nodes: N[],
  ) => void
  onConnectStart?: (
    event: import('react').PointerEvent | PointerEvent,
    params: {
      nodeId: string | null
      handleId: string | null
      handleType: 'source' | 'target' | null
    },
  ) => void
  onConnectEnd?: (
    event: import('react').PointerEvent,
    connection: Connection | null,
  ) => void
  onMoveStart?: (
    event: MouseEvent | TouchEvent | null,
    viewport: Viewport,
  ) => void
  onMoveEnd?: (
    event: MouseEvent | TouchEvent | null,
    viewport: Viewport,
  ) => void
  onBeforeDelete?: (selection: {
    nodes: N[]
    edges: E[]
  }) =>
    | boolean
    | { nodes: N[]; edges: E[] }
    | Promise<boolean | { nodes: N[]; edges: E[] }>
  onNodesDelete?: (nodes: N[]) => void
  onEdgesDelete?: (edges: E[]) => void
  onDelete?: (selection: { nodes: N[]; edges: E[] }) => void
  onPaneScroll?: (event?: import('react').WheelEvent) => void
  onPaneMouseEnter?: (event: import('react').MouseEvent) => void
  onPaneMouseMove?: (event: import('react').MouseEvent) => void
  onPaneMouseLeave?: (event: import('react').MouseEvent) => void
  onClickConnectStart?: (
    event: MouseEvent,
    params: {
      nodeId: string | null
      handleId: string | null
      handleType: 'source' | 'target' | null
    },
  ) => void
  onClickConnectEnd?: (event: MouseEvent, connection: Connection | null) => void
  onSelectionStart?: (event: import('react').PointerEvent) => void
  onSelectionEnd?: (event: import('react').PointerEvent) => void
  onSelectionDragStart?: (
    event: import('react').PointerEvent,
    nodes: N[],
  ) => void
  onSelectionDrag?: (event: import('react').PointerEvent, nodes: N[]) => void
  onSelectionDragStop?: (
    event: import('react').PointerEvent,
    nodes: N[],
  ) => void
  onSelectionContextMenu?: (
    event: import('react').MouseEvent,
    nodes: N[],
  ) => void
  forceColorMode?: 'light' | 'dark' | 'system'
  theme?: string | FreeflowTheme
  themeRegistry?: ThemeRegistry
}
function Renderer<N extends Node, E extends Edge>(
  props: FreeflowProps<N, E> & { rootRef: ForwardedRef<HTMLDivElement> },
) {
  const inheritedTheme = useFreeflowTheme()
  const activeTheme = useMemo(
    () =>
      props.theme
        ? (props.themeRegistry ?? defaultThemeRegistry).resolve(props.theme)
        : inheritedTheme,
    [props.theme, props.themeRegistry, inheritedTheme],
  )
  const store = useFreeflowStoreApi(),
    instance = useFreeflow<N, E>()
  const storedNodes = useNodes<N>(),
    storedEdges = useEdges<E>()
  const shared = useContext(SharedDiagram)
  const liveViewport = useViewport()
  const internalsVersion = useStore((state) => state.internalsVersion)
  const options = useStore((s) => s)
  const locked = !!options.locked
  const nodes = props.nodes ?? storedNodes,
    edges = props.edges ?? storedEdges
  const originals = useMemo(
      () => new Map(nodes.map((n) => [n.id, n])),
      [nodes],
    ),
    edgeLookup = useMemo(() => new Map(edges.map((e) => [e.id, e])), [edges])
  const renderedEdges = useMemo(
    () =>
      edges.map((edge) => ({
        ...props.defaultEdgeOptions,
        ...edge,
        style: { ...props.defaultEdgeOptions?.style, ...edge.style },
      })) as E[],
    [edges, props.defaultEdgeOptions],
  )
  const root = useRef<HTMLDivElement>(null),
    initialized = useRef(false),
    fitted = useRef(false)
  const descriptionId = useId()
  const flowId = useId()
  useImperativeHandle(props.rootRef, () => root.current!, [])
  const [announcement, setAnnouncement] = useState('')
  const [handles, setHandles] = useState<CanvasHandle[]>([])
  const { onInit, onViewportChange, onMove } = props
  useLayoutEffect(() => {
    attachRoot(store, root.current)
    store.setState({ domNode: root.current })
    const element = root.current
    const resize = () => {
      if (element && element.clientWidth && element.clientHeight)
        store.setState({
          width: element.clientWidth,
          height: element.clientHeight,
        })
    }
    resize()
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(resize)
    if (element) observer?.observe(element)
    return () => {
      observer?.disconnect()

      attachRoot(store, null)
      store.setState({ domNode: null })
    }
  }, [store])
  useLayoutEffect(() => {
    store.setState({ nodes, edges })
  }, [store, nodes, edges])
  useLayoutEffect(() => {
    store.setState({
      onNodesChange: props.onNodesChange as
        ((c: NodeChangeset) => void) | undefined,
      onEdgesChange: props.onEdgesChange as
        ((c: EdgeChangeset) => void) | undefined,
      snapToGrid: props.snapToGrid,
      snapGrid: props.snapGrid,
      nodesDraggable: props.nodesDraggable,
      nodesConnectable: props.nodesConnectable,
      nodesFocusable: props.nodesFocusable ?? true,
      edgesFocusable: props.edgesFocusable ?? true,
      edgesReconnectable: props.edgesReconnectable ?? true,
      elementsSelectable: props.elementsSelectable,
      elevateNodesOnSelect: props.elevateNodesOnSelect ?? true,
      elevateEdgesOnSelect: props.elevateEdgesOnSelect ?? true,
      selectNodesOnDrag: props.selectNodesOnDrag ?? true,
      connectionMode: props.connectionMode,
      connectOnClick: props.connectOnClick ?? true,
      nodeDragThreshold: props.nodeDragThreshold ?? 1,
      connectionDragThreshold: props.connectionDragThreshold ?? 1,
      autoPanOnNodeFocus: props.autoPanOnNodeFocus ?? true,
      autoPanOnConnect: props.autoPanOnConnect ?? true,
      autoPanOnNodeDrag: props.autoPanOnNodeDrag ?? true,
      autoPanSpeed: props.autoPanSpeed ?? 15,
      connectionRadius: props.connectionRadius ?? 20,
      noPanClassName: props.noPanClassName ?? 'nopan',
      defaultEdgeOptions: props.defaultEdgeOptions,
      fitViewQueued: !!props.fitView && !fitted.current,
      fitViewOptions: props.fitViewOptions,
      onConnect: props.onConnect,
      onConnectStart: props.onConnectStart,
      onConnectEnd: props.onConnectEnd,
      onClickConnectStart: props.onClickConnectStart,
      onClickConnectEnd: props.onClickConnectEnd,
      onNodeDragStart: props.onNodeDragStart,
      onNodeDrag: props.onNodeDrag,
      onNodeDragStop: props.onNodeDragStop,
      onSelectionDragStart: props.onSelectionDragStart,
      onSelectionDrag: props.onSelectionDrag,
      onSelectionDragStop: props.onSelectionDragStop,
      onMoveStart: props.onMoveStart,
      onMove: props.onMove,
      onMoveEnd: props.onMoveEnd,
      onNodesDelete: props.onNodesDelete,
      onEdgesDelete: props.onEdgesDelete,
      onDelete: props.onDelete,
      onBeforeDelete: props.onBeforeDelete,
      onError: props.onError,
      onViewportChange: props.onViewportChange,
      isValidConnection: props.isValidConnection,
      debug: props.debug ?? false,
      flowId,
      zIndexMode: props.zIndexMode ?? 'basic',
      ariaLabelConfig: props.ariaLabelConfig,
      minZoom:
        props.minZoom ?? store.optionsStore.getInitialState().minZoom ?? 0.5,
      maxZoom:
        props.maxZoom ?? store.optionsStore.getInitialState().maxZoom ?? 2,
      nodeOrigin:
        props.nodeOrigin ?? store.optionsStore.getInitialState().nodeOrigin,
      nodeExtent: props.nodeExtent,
      translateExtent: props.translateExtent,
    })
  }, [
    store,
    props.minZoom,
    props.maxZoom,
    props.nodeOrigin,
    props.ariaLabelConfig,
    props.onNodesChange,
    props.onEdgesChange,
    props.snapToGrid,
    props.snapGrid,
    props.nodesDraggable,
    props.nodesConnectable,
    props.nodesFocusable,
    props.edgesFocusable,
    props.edgesReconnectable,
    props.elementsSelectable,
    props.elevateNodesOnSelect,
    props.elevateEdgesOnSelect,
    props.selectNodesOnDrag,
    props.connectionMode,
    props.connectOnClick,
    props.nodeDragThreshold,
    props.connectionDragThreshold,
    props.autoPanOnNodeFocus,
    props.autoPanOnConnect,
    props.autoPanOnNodeDrag,
    props.autoPanSpeed,
    props.connectionRadius,
    props.noPanClassName,
    props.defaultEdgeOptions,
    props.fitView,
    props.fitViewOptions,
    props.onConnect,
    props.onConnectStart,
    props.onConnectEnd,
    props.onClickConnectStart,
    props.onClickConnectEnd,
    props.onNodeDragStart,
    props.onNodeDrag,
    props.onNodeDragStop,
    props.onSelectionDragStart,
    props.onSelectionDrag,
    props.onSelectionDragStop,
    props.onMoveStart,
    props.onMove,
    props.onMoveEnd,
    props.onNodesDelete,
    props.onEdgesDelete,
    props.onDelete,
    props.onBeforeDelete,
    props.onError,
    props.onViewportChange,
    props.isValidConnection,
    props.debug,
    props.defaultNodes,
    props.defaultEdges,
    props.zIndexMode,
    props.nodeExtent,
    props.translateExtent,
    flowId,
  ])
  useLayoutEffect(() => {
    const rootElement = root.current
    if (!rootElement) return
    const canvas = rootElement.querySelector<HTMLElement>(
      ':scope > [data-graph-surface]',
    )
    if (!canvas) return
    const canvasBounds = canvas.getBoundingClientRect()
    const scale = diagramScale(canvas)
    const measured = [
      ...rootElement.querySelectorAll<HTMLElement>('[data-flow-handle]'),
    ]
      .filter((el) => el.closest('[data-graph-surface]') === canvas)
      .map((element) => {
        const bounds = element.getBoundingClientRect()
        return {
          nodeId: element.dataset.nodeId ?? '',
          id: element.dataset.handleId || null,
          type:
            element.dataset.handleType === 'target'
              ? ('target' as const)
              : ('source' as const),
          position: (element.dataset.handlePosition ??
            'right') as CanvasHandle['position'],
          x:
            (bounds.left + bounds.width / 2 - canvasBounds.left) /
              scale /
              liveViewport.zoom -
            liveViewport.x / liveViewport.zoom,
          y:
            (bounds.top + bounds.height / 2 - canvasBounds.top) /
              scale /
              liveViewport.zoom -
            liveViewport.y / liveViewport.zoom,
        }
      })
      .filter((handle) => handle.nodeId)
    setHandles((current) =>
      JSON.stringify(current) === JSON.stringify(measured) ? current : measured,
    )
  }, [liveViewport, nodes, internalsVersion])
  const ready = useCallback(
    (api: Camera) => {
      attachCamera(store, api)
      store.setState({ panZoom: api })
    },
    [store],
  )
  useLayoutEffect(() => {
    store.setState({ ariaLiveMessage: announcement })
  }, [announcement, store])
  useEffect(() => {
    if (!store.camera || initialized.current) return
    initialized.current = true

    onInit?.(instance)
  }, [instance, store, onInit, props.fitView, props.fitViewOptions])
  useEffect(() => {
    if (
      !props.fitView ||
      !store.camera ||
      !nodes.length ||
      fitted.current ||
      !(root.current?.clientWidth || props.width) ||
      !(root.current?.clientHeight || props.height)
    )
      return
    fitted.current = true
    void instance
      .fitView({
        minZoom: props.minZoom ?? options.minZoom,
        maxZoom: props.maxZoom ?? options.maxZoom,
        ...props.fitViewOptions,
      })
      .then(() => {
        store.setState({ fitViewQueued: false })
      })
  }, [
    instance,
    store,
    nodes.length,
    props.fitView,
    props.fitViewOptions,
    props.minZoom,
    props.maxZoom,
    props.width,
    props.height,
    options.minZoom,
    options.maxZoom,
    options.width,
    options.height,
  ])
  useEffect(() => {
    if (!props.fitView || typeof ResizeObserver === 'undefined') return
    const el = root.current
    if (!el) return
    let lastW = el.clientWidth
    let lastH = el.clientHeight
    const observer = new ResizeObserver(() => {
      if (el.clientWidth <= 0 || el.clientHeight <= 0) return
      if (el.clientWidth === lastW && el.clientHeight === lastH) return
      lastW = el.clientWidth
      lastH = el.clientHeight
      if (store.camera && nodes.length > 0) {
        void instance.fitView({
          minZoom: props.minZoom ?? options.minZoom,
          maxZoom: props.maxZoom ?? options.maxZoom,
          ...props.fitViewOptions,
        })
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [
    instance,
    nodes.length,
    options.maxZoom,
    options.minZoom,
    props.fitView,
    props.fitViewOptions,
    props.maxZoom,
    props.minZoom,
    store,
  ])
  const move = useCallback(
    (vp: Viewport) => {
      store.setState({ viewport: vp })
      onViewportChange?.(vp)
    },
    [store, onViewportChange],
  )
  const handleMove = useCallback(
    (vp: Viewport, event: MouseEvent | TouchEvent | null) => {
      onMove?.(event, vp)
    },
    [onMove],
  )
  const graph = useMemo<Graph>(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const dimensions = (node: N) => ({
      width:
        node.width ??
        node.initialWidth ??
        node.measured?.width ??
        (typeof node.style?.width === 'number' ? node.style.width : 150),
      height:
        node.height ??
        node.initialHeight ??
        node.measured?.height ??
        (typeof node.style?.height === 'number' ? node.style.height : 48),
    })
    const memo = new Map<string, { x: number; y: number }>()
    const visiting = new Set<string>()
    const absolute = (node: N) => {
      const cached = memo.get(node.id)
      if (cached) return cached
      if (visiting.has(node.id)) throw new Error('Cyclic parent reference')
      visiting.add(node.id)
      const pos = { ...node.position }
      if (node.parentId) {
        const parent = byId.get(node.parentId)
        if (parent) {
          const parentPosition = absolute(parent)
          pos.x += parentPosition.x
          pos.y += parentPosition.y
        }
      }
      const size = dimensions(node)
      const origin = node.origin ?? props.nodeOrigin ?? [0, 0]
      pos.x -= size.width * origin[0]
      pos.y -= size.height * origin[1]
      visiting.delete(node.id)
      memo.set(node.id, pos)
      return pos
    }
    const displayed = nodes
      .filter((n) => !n.hidden)
      .map((n) => ({
        id: n.id,
        label: typeof n.data.label === 'string' ? n.data.label : n.id,
        kind: n.type ?? 'default',
        ...absolute(n),
        ...dimensions(n),
        color: '#a4a7b3',
        parentId: n.parentId,
      }))
    const ids = new Set(displayed.map((n) => n.id))
    return {
      nodes: displayed,
      edges: renderedEdges
        .filter((e) => !e.hidden && ids.has(e.source) && ids.has(e.target))
        .sort((a, b) => {
          const layer = (e: E) =>
            (e.zIndex ?? 0) +
            (props.zIndexMode !== 'manual' &&
            props.elevateEdgesOnSelect !== false &&
            (e.selected ||
              byId.get(e.source)?.selected ||
              byId.get(e.target)?.selected)
              ? 1000
              : 0)
          return layer(a) - layer(b)
        })
        .map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          label: typeof e.label === 'string' ? e.label : '',
          type:
            e.type === 'straight'
              ? 'straight'
              : e.type === 'step' || e.type === 'smoothstep'
                ? 'step'
                : 'bezier',
        })),
    }
  }, [
    nodes,
    renderedEdges,
    props.nodeOrigin,
    props.elevateEdgesOnSelect,
    props.zIndexMode,
  ])
  useLayoutEffect(() => {
    if (!props.onError) return
    const ids = new Set(nodes.map((n) => n.id))
    for (const e of edges)
      if (!ids.has(e.source) || !ids.has(e.target))
        props.onError('008', 'Missing endpoint for edge ' + e.id)
    for (const n of nodes)
      if (
        n.type &&
        !['input', 'output', 'default', 'group'].includes(n.type) &&
        !props.nodeTypes?.[n.type]
      )
        props.onError('003', 'Unknown node type ' + n.type)
  }, [props, nodes, edges])
  const byId = useMemo(
    () => new Map(graph.nodes.map((n) => [n.id, n])),
    [graph.nodes],
  )
  const renderedEdgeLookup = useMemo(
    () => new Map(renderedEdges.map((e) => [e.id, e])),
    [renderedEdges],
  )
  const canvasHandles = useMemo<CanvasHandle[]>(() => {
    const customNodes = new Set(handles.map((handle) => handle.nodeId))
    const implicit = graph.nodes.flatMap((node) => {
      if (customNodes.has(node.id)) return []
      const original = originals.get(node.id)
      if (original?.handles?.length)
        return original.handles.map((h) => ({
          nodeId: node.id,
          id: h.id ?? null,
          type: h.type,
          position: h.position,
          x: node.x + h.x + (h.width ?? 0) / 2,
          y: node.y + h.y + (h.height ?? 0) / 2,
        }))
      const point = (position: import('./types').Position) =>
        position === 'left'
          ? { x: node.x, y: node.y + node.height / 2 }
          : position === 'right'
            ? { x: node.x + node.width, y: node.y + node.height / 2 }
            : position === 'top'
              ? { x: node.x + node.width / 2, y: node.y }
              : { x: node.x + node.width / 2, y: node.y + node.height }
      const sourcePosition = original?.sourcePosition ?? 'bottom'
      const targetPosition = original?.targetPosition ?? 'top'
      const source = {
        nodeId: node.id,
        id: null,
        type: 'source' as const,
        position: sourcePosition,
        ...point(sourcePosition),
      }
      const target = {
        nodeId: node.id,
        id: null,
        type: 'target' as const,
        position: targetPosition,
        ...point(targetPosition),
      }
      if (original?.type === 'input') return [source]
      if (original?.type === 'output') return [target]
      if (original?.type === 'group') return []
      return [source, target]
    })
    return [...handles, ...implicit]
  }, [graph.nodes, handles, originals])
  const edgeHandles = useMemo(
    () =>
      Object.fromEntries(
        renderedEdges.map((edge) => [
          edge.id,
          { sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle },
        ]),
      ),
    [renderedEdges],
  )
  useLayoutEffect(() => {
    attachControlled(store, Boolean(props.nodes), Boolean(props.edges))
    return () => attachControlled(store, false, false)
  }, [store, props.nodes, props.edges])
  const commitNodes = useCallback(
    (input: NodeChange<N>[]) => {
      store.commitNodeChanges(input as NodeChange[])
    },
    [store],
  )
  useLayoutEffect(() => {
    function install() {
      attachDeleteHooks(store, {
        before: props.onBeforeDelete
          ? async (items) =>
              await props.onBeforeDelete!({
                nodes: items.nodes as N[],
                edges: items.edges as E[],
              })
          : undefined,
        after: (items) => {
          if (items.edges.length) props.onEdgesDelete?.(items.edges as E[])
          if (items.nodes.length) props.onNodesDelete?.(items.nodes as N[])
          if (items.nodes.length || items.edges.length)
            props.onDelete?.({
              nodes: items.nodes as N[],
              edges: items.edges as E[],
            })
        },
      })
    }
    function uninstall() {
      attachDeleteHooks(store, undefined)
    }
    install()
    return uninstall
  }, [store, props])
  useMeasurements(root, store, nodes, commitNodes)
  const commitEdges = useCallback(
    (input: EdgeChange<E>[]) => {
      store.commitEdgeChanges(input as EdgeChange[])
    },
    [store],
  )
  const selectionKey = (kind: 'node' | 'edge', id: string) => kind + ':' + id
  const select = (ids: string[]) => {
    const selected = new Set(ids)
    commitNodes(
      nodes
        .filter(
          (n) => !!n.selected !== selected.has(selectionKey('node', n.id)),
        )
        .map((n) => ({
          type: 'select',
          id: n.id,
          selected: selected.has(selectionKey('node', n.id)),
        })),
    )
    commitEdges(
      edges
        .filter(
          (e) => !!e.selected !== selected.has(selectionKey('edge', e.id)),
        )
        .map((e) => ({
          type: 'select',
          id: e.id,
          selected: selected.has(selectionKey('edge', e.id)),
        })),
    )
    props.onSelectionChange?.({
      nodes: nodes.filter((n) => selected.has(selectionKey('node', n.id))),
      edges: edges.filter((e) => selected.has(selectionKey('edge', e.id))),
    })
  }
  const [contextMenu, setContextMenu] = useState<ContextMenuTarget | null>(null)
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  const [editingLabel, setEditingLabel] = useState('')
  const closeContextMenu = useCallback(() => setContextMenu(null), [])
  const startEditNodeLabel = useCallback((node: N) => {
    setEditingNodeId(node.id)
    setEditingLabel(
      typeof node.data.label === 'string' || typeof node.data.label === 'number'
        ? String(node.data.label)
        : node.id,
    )
  }, [])
  const commitEditNodeLabel = useCallback(
    (node: N, nextLabel: string) => {
      setEditingNodeId(null)
      const currentLabel =
        typeof node.data.label === 'string' ||
        typeof node.data.label === 'number'
          ? String(node.data.label)
          : node.id
      if (nextLabel === currentLabel) return
      commitNodes([
        {
          type: 'replace',
          id: node.id,
          item: {
            ...node,
            data: { ...node.data, label: nextLabel },
          },
        },
      ])
    },
    [commitNodes],
  )
  const updateContextNode = useCallback(
    (updated: N) => {
      commitNodes([{ type: 'replace', id: updated.id, item: updated }])
    },
    [commitNodes],
  )
  const duplicateContextNode = useCallback(
    (node: N) => {
      const id = crypto.randomUUID()
      const copy: N = {
        ...node,
        id,
        position: { x: node.position.x + 24, y: node.position.y + 24 },
        selected: true,
        parentId: undefined,
      }
      const deselect: NodeChange<N>[] = nodes
        .filter((item) => item.selected)
        .map((item) => ({ type: 'select', id: item.id, selected: false }))
      commitNodes([...deselect, { type: 'add', item: copy }])
    },
    [nodes, commitNodes],
  )
  const deleteContextNode = useCallback(
    (node: N) => {
      void deleteFlowElements<N, E>(store, { nodes: [{ id: node.id }] })
    },
    [store],
  )
  const updateContextEdge = useCallback(
    (updated: E) => {
      commitEdges([{ type: 'replace', id: updated.id, item: updated }])
    },
    [commitEdges],
  )
  const deleteContextEdge = useCallback(
    (edge: E) => {
      void deleteFlowElements<N, E>(store, { edges: [{ id: edge.id }] })
    },
    [store],
  )
  const autoArrangeContextNodes = useCallback(() => {
    if (!graph.nodes.length) return
    void import('../layout/graphLayout').then(({ layoutGraph }) => {
      const arranged = layoutGraph(graph, {
        mode: 'ranked',
        direction: 'left-to-right',
        origin: { x: 0, y: 0 },
        nodeGap: 60,
        rankGap: 80,
      })
      const nextById = new Map(arranged.nodes.map((item) => [item.id, item]))
      const changes: NodeChange<N>[] = []
      for (const item of arranged.nodes) {
        const original = originals.get(item.id)
        if (!original) continue
        const parent = item.parentId ? nextById.get(item.parentId) : undefined
        const origin = original.origin ?? props.nodeOrigin ?? [0, 0]
        changes.push({
          type: 'position',
          id: item.id,
          position: {
            x: item.x + item.width * origin[0] - (parent?.x ?? 0),
            y: item.y + item.height * origin[1] - (parent?.y ?? 0),
          },
        })
      }
      if (changes.length) commitNodes(changes)
      requestAnimationFrame(() => void instance.fitView())
    })
  }, [graph, originals, props.nodeOrigin, commitNodes, instance])
  const change = (next: Graph) => {
    const nextById = new Map(next.nodes.map((n) => [n.id, n])),
      nextEdgeIds = new Set(next.edges.map((e) => e.id))
    const deletedNodes = graph.nodes
      .filter((n) => !nextById.has(n.id))
      .map((n) => originals.get(n.id)!)
    const deletedEdges = graph.edges
      .filter((e) => !nextEdgeIds.has(e.id))
      .map((e) => edgeLookup.get(e.id)!)
    const changes: NodeChange<N>[] = []
    for (const n of graph.nodes) {
      const item = nextById.get(n.id)
      if (!item) {
        changes.push({ id: n.id, type: 'remove' })
        continue
      }
      const parent = item.parentId ? nextById.get(item.parentId) : undefined
      const prevParent = n.parentId ? byId.get(n.parentId) : undefined
      const original = originals.get(n.id)
      const origin = original?.origin ?? props.nodeOrigin ?? [0, 0]
      const nextPosition = {
        x: item.x + item.width * origin[0] - (parent?.x ?? 0),
        y: item.y + item.height * origin[1] - (parent?.y ?? 0),
      }
      const prevPosition = {
        x: n.x + n.width * origin[0] - (prevParent?.x ?? 0),
        y: n.y + n.height * origin[1] - (prevParent?.y ?? 0),
      }
      if (
        n.x !== item.x ||
        n.y !== item.y ||
        nextPosition.x !== prevPosition.x ||
        nextPosition.y !== prevPosition.y
      ) {
        changes.push({
          type: 'position',
          id: n.id,
          position: nextPosition,
        })
      }
      if (n.width !== item.width || n.height !== item.height)
        changes.push({
          type: 'dimensions',
          id: n.id,
          dimensions: { width: item.width, height: item.height },
          setAttributes: true,
        })
    }
    commitNodes(changes)
    const edgeChanges: EdgeChange<E>[] = graph.edges
      .filter((e) => !nextEdgeIds.has(e.id))
      .map((e) => ({ type: 'remove', id: e.id }))
    commitEdges(edgeChanges)
    if (deletedEdges.length) props.onEdgesDelete?.(deletedEdges)
    if (deletedNodes.length) props.onNodesDelete?.(deletedNodes)
    if (deletedNodes.length || deletedEdges.length)
      props.onDelete?.({ nodes: deletedNodes, edges: deletedEdges })
  }
  const isConnectable = (id: string) =>
    isNodeConnectable(
      originals.get(id),
      locked,
      options.nodesConnectable ?? props.nodesConnectable,
    )
  const isDraggable = (id: string) =>
    isNodeDraggable(
      originals.get(id),
      locked,
      options.nodesDraggable ?? props.nodesDraggable,
    )
  const render = (item: FlowNode) => {
    const n = originals.get(item.id)!
    const Custom = props.nodeTypes?.[item.kind]
    return (
      <div className="freeflow__node-content">
        {Custom ? (
          <NodeRuntimeProvider
            value={{
              nodeId: n.id,
              selected: !!n.selected,
              connectable: isConnectable(n.id),
              activeHandle: options.connection?.fromHandle,
            }}
          >
            <Custom
              id={n.id}
              data={n.data}
              type={item.kind}
              selected={!!n.selected}
              dragging={!!n.dragging}
              draggable={isDraggable(n.id)}
              selectable={
                (options.elementsSelectable ?? props.elementsSelectable) !==
                  false && n.selectable !== false
              }
              deletable={n.deletable !== false}
              zIndex={n.zIndex ?? 0}
              width={item.width}
              height={item.height}
              parentId={n.parentId}
              sourcePosition={n.sourcePosition}
              targetPosition={n.targetPosition}
              dragHandle={n.dragHandle}
              positionAbsoluteX={item.x}
              positionAbsoluteY={item.y}
              isConnectable={isConnectable(n.id)}
            />
          </NodeRuntimeProvider>
        ) : editingNodeId === n.id ? (
          <input
            ref={(element) => {
              element?.focus()
            }}
            aria-label={`Edit ${n.id} label`}
            className="flow-node__label-input nodrag"
            value={editingLabel}
            onChange={(event) => setEditingLabel(event.target.value)}
            onBlur={() => commitEditNodeLabel(n, editingLabel)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                commitEditNodeLabel(n, editingLabel)
              } else if (event.key === 'Escape') {
                event.preventDefault()
                setEditingNodeId(null)
              }
            }}
          />
        ) : (
          ((n.data.label ?? n.id) as ReactNode)
        )}
      </div>
    )
  }
  const renderCustomEdge = (
    item: import('./canvas/model').FlowEdge,
    geometry: CanvasEdgeGeometry,
  ) => {
    const edge = renderedEdgeLookup.get(item.id)
    if (!edge) return null
    const markerKey = geometry.markerId + '-' + encodeURIComponent(edge.id)
    const markerStart = markerUrl(edge.markerStart, markerKey + '-start'),
      markerEnd = markerUrl(edge.markerEnd, markerKey + '-end')
    const definitions = (
      <defs>
        <EdgeMarkerDefinition
          id={markerKey + '-start'}
          marker={edge.markerStart}
          color={props.defaultMarkerColor}
        />
        <EdgeMarkerDefinition
          id={markerKey + '-end'}
          marker={edge.markerEnd}
          color={props.defaultMarkerColor}
        />
      </defs>
    )
    const Custom = props.edgeTypes?.[edge.type ?? 'default']
    if (Custom) {
      return (
        <EdgeRuntimeProvider
          value={{
            edgeId: edge.id,
            selected: !!edge.selected,
            x: geometry.labelX,
            y: geometry.labelY,
          }}
        >
          {definitions}
          <Custom
            id={edge.id}
            type={edge.type}
            sourceHandleId={edge.sourceHandle}
            targetHandleId={edge.targetHandle}
            interactionWidth={edge.interactionWidth}
            selectable={edge.selectable}
            deletable={edge.deletable}
            pathOptions={edge.pathOptions}
            source={edge.source}
            target={edge.target}
            sourceX={geometry.sourceX}
            sourceY={geometry.sourceY}
            targetX={geometry.targetX}
            targetY={geometry.targetY}
            sourcePosition={geometry.sourcePosition}
            targetPosition={geometry.targetPosition}
            data={edge.data}
            selected={!!edge.selected}
            animated={!!edge.animated}
            style={edge.style}
            label={edge.label}
            {...edgeLabelOptions(edge)}
            markerStart={markerStart}
            markerEnd={markerEnd}
          />
        </EdgeRuntimeProvider>
      )
    }
    return (
      <>
        {definitions}
        <path
          className={`flow-edge freeflow__edge-path ${edge.animated ? 'freeflow__edge-path--animated' : ''}`}
          d={geometry.path}
          style={edge.style}
          markerStart={markerStart}
          markerEnd={activeTheme?.edges.hideArrowheads ? undefined : markerEnd}
        />
        {edge.label !== undefined && (
          <EdgeLabel
            x={geometry.labelX}
            y={geometry.labelY}
            label={edge.label}
            options={edge}
          />
        )}
      </>
    )
  }
  const connectHandles = (connection: Connection) => {
    if (props.isValidConnection && !props.isValidConnection(connection)) return
    props.onConnect?.(connection)
    if (!props.edges) {
      const updated = addEdge<E>(
        { ...props.defaultEdgeOptions, ...connection } as E,
        edges,
      )
      if (updated !== edges)
        commitEdges([{ type: 'add', item: updated[updated.length - 1] }])
    }
  }
  const reconnectHandles = (edgeId: string, connection: Connection) => {
    const edge = edgeLookup.get(edgeId)
    if (
      !edge ||
      (props.isValidConnection && !props.isValidConnection(connection))
    )
      return
    props.onReconnect?.(edge, connection)
    if (!props.edges)
      commitEdges([
        { type: 'replace', id: edge.id, item: { ...edge, ...connection } },
      ])
  }
  const interactionChange = useCallback(
    (state: CanvasInteractionState) => {
      const fromNode = state.connection.fromNodeId
          ? (store.nodesStore
              .getState()
              .nodeLookup.get(state.connection.fromNodeId) ?? null)
          : null,
        toNode = state.connection.toNodeId
          ? (store.nodesStore
              .getState()
              .nodeLookup.get(state.connection.toNodeId) ?? null)
          : null,
        connection =
          state.connection.inProgress &&
          fromNode &&
          state.connection.from &&
          state.connection.fromHandle &&
          state.connection.fromPosition &&
          state.connection.to &&
          state.connection.toPosition &&
          state.connection.pointer
            ? {
                inProgress: true as const,
                fromNode,
                toNode,
                from: state.connection.from,
                fromHandle: state.connection.fromHandle,
                fromPosition: state.connection.fromPosition,
                to: state.connection.to,
                toHandle: state.connection.toHandle,
                toPosition: state.connection.toPosition,
                pointer: state.connection.pointer,
                isValid: state.connection.isValid,
              }
            : {
                inProgress: false as const,
                fromNode: null,
                toNode: null,
                from: null,
                fromHandle: null,
                fromPosition: null,
                to: null,
                toHandle: null,
                toPosition: null,
                pointer: null,
                isValid: null,
              }
      store.setState({
        connection,
        paneDragging: state.paneDragging,
        userSelectionRect: state.userSelectionRect,
        userSelectionActive: state.userSelectionRect !== null,
      })
    },
    [store],
  )
  const width = store.root?.clientWidth || props.width || 0,
    height = store.root?.clientHeight || props.height || 0
  const nodeVisible = (id: string) => {
    const box = byId.get(id)
    return (
      !!box &&
      (!props.onlyRenderVisibleElements ||
        intersectsViewport(box, liveViewport, width, height))
    )
  }
  const keys = (
    event: import('react').KeyboardEvent,
    id: string,
    node: boolean,
  ) => {
    if (props.disableKeyboardA11y || event.target !== event.currentTarget)
      return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      select([selectionKey(node ? 'node' : 'edge', id)])
    } else if (event.key === 'Escape') select([])
    else if (
      node &&
      ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)
    ) {
      const n = originals.get(id)
      if (!n || !isDraggable(id)) return
      event.preventDefault()
      const step = event.shiftKey ? 40 : 5
      const dx =
          event.key === 'ArrowRight'
            ? step
            : event.key === 'ArrowLeft'
              ? -step
              : 0,
        dy =
          event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0
      const position = { x: n.position.x + dx, y: n.position.y + dy }
      const describe =
        props.ariaLabelConfig?.['node.a11yDescription.ariaLiveMessage']
      setAnnouncement(
        describe
          ? describe({
              direction: event.key.slice(5).toLowerCase(),
              ...position,
            })
          : n.id + ' moved to ' + position.x + ', ' + position.y,
      )
      commitNodes([
        {
          type: 'position',
          id,
          position: {
            x:
              n.position.x +
              (event.key === 'ArrowRight'
                ? step
                : event.key === 'ArrowLeft'
                  ? -step
                  : 0),
            y:
              n.position.y +
              (event.key === 'ArrowDown'
                ? step
                : event.key === 'ArrowUp'
                  ? -step
                  : 0),
          },
        },
      ])
    } else if (
      (Array.isArray(props.deleteKeyCode)
        ? props.deleteKeyCode
        : [
            props.deleteKeyCode === undefined
              ? 'Backspace'
              : props.deleteKeyCode,
          ]
      ).includes(event.key)
    ) {
      event.preventDefault()
      void instance.deleteElements(
        node ? { nodes: [{ id }] } : { edges: [{ id }] },
      )
    }
  }
  const presentation: CanvasPresentation = {
    edgeGeometry: (id, p) => {
      const edge = edgeLookup.get(id)
      switch (edge?.type ?? props.defaultEdgeOptions?.type) {
        case 'straight':
          return getStraightPath(p)
        case 'simplebezier':
          return getSimpleBezierPath(p)
        case 'step':
          return getSmoothStepPath({
            ...p,
            ...edge?.pathOptions,
            borderRadius: 0,
          })
        case 'smoothstep':
          return getSmoothStepPath({
            ...p,
            ...(activeTheme
              ? { borderRadius: activeTheme.edges.smoothstepRadius }
              : {}),
            ...edge?.pathOptions,
          })
        default:
          return getBezierPath({ ...p, ...edge?.pathOptions })
      }
    },
    edgeInteractionWidth: (id) =>
      edgeLookup.get(id)?.interactionWidth ??
      props.defaultEdgeOptions?.interactionWidth ??
      20,
    edgeReconnectable: (id, end) => {
      const setting =
        edgeLookup.get(id)?.reconnectable ?? props.edgesReconnectable ?? true
      return setting === true || setting === end
    },

    keyboardEnabled: !props.disableKeyboardA11y,
    showNode: nodeVisible,
    showEdge: (id) => {
      if (!props.onlyRenderVisibleElements) return true
      const e = edgeLookup.get(id),
        a = e && byId.get(e.source),
        b = e && byId.get(e.target)
      return (
        !!a &&
        !!b &&
        intersectsViewport(
          {
            x: Math.min(a.x, b.x),
            y: Math.min(a.y, b.y),
            width: Math.max(a.x + a.width, b.x + b.width) - Math.min(a.x, b.x),
            height:
              Math.max(a.y + a.height, b.y + b.height) - Math.min(a.y, b.y),
          },
          liveViewport,
          width,
          height,
        )
      )
    },
    nodeAttrs: (id) => {
      const n = originals.get(id)!
      return {
        tabIndex: (n.focusable ?? props.nodesFocusable ?? true) ? 0 : undefined,
        ...n.domAttributes,
        role: n.ariaRole ?? 'group',
        className: n.className,
        'aria-roledescription': 'node',
        'aria-label':
          n.ariaLabel ??
          (typeof n.data.label === 'string' ? n.data.label : n.id),
        'aria-describedby': props.disableKeyboardA11y
          ? undefined
          : descriptionId + '-nodes',
        style: {
          ...n.style,
          zIndex: (() => {
            const isParentGroup =
              n.type === 'group' ||
              nodes.some((candidate) => candidate.parentId === n.id)
            if (isParentGroup) return n.zIndex ?? 0
            let depth = 0
            let cursor = n.parentId
            while (cursor && depth < 10) {
              depth++
              cursor = byId.get(cursor)?.parentId
            }
            const base = (n.zIndex ?? 0) + depth * 10
            const selectedBoost =
              props.zIndexMode !== 'manual' &&
              props.elevateNodesOnSelect !== false &&
              n.selected
                ? 1000
                : 0
            return base + selectedBoost
          })(),
        },
        onMouseEnter: (e) => props.onNodeMouseEnter?.(e, n),
        onMouseMove: (e) => props.onNodeMouseMove?.(e, n),
        onMouseLeave: (e) => props.onNodeMouseLeave?.(e, n),
        onKeyDown: (e) => keys(e, id, true),
        onFocus: (e) => {
          const box = byId.get(id)
          if (
            box &&
            e.target === e.currentTarget &&
            props.autoPanOnNodeFocus !== false &&
            !intersectsViewport(box, liveViewport, width, height)
          )
            void instance.setCenter(
              box.x + box.width / 2,
              box.y + box.height / 2,
            )
        },
      }
    },
    edgeAttrs: (id) => {
      const edge = edgeLookup.get(id)!
      return {
        tabIndex:
          (edge.focusable ?? props.edgesFocusable ?? true) ? 0 : undefined,
        ...edge.domAttributes,
        role: edge.ariaRole ?? 'group',
        className: edge.className,
        'aria-roledescription': 'edge',
        'aria-label':
          edge.ariaLabel ?? 'Edge from ' + edge.source + ' to ' + edge.target,
        'aria-describedby': props.disableKeyboardA11y
          ? undefined
          : descriptionId + '-edges',
        onMouseEnter: (e) => props.onEdgeMouseEnter?.(e, edge),
        onMouseLeave: (e) => props.onEdgeMouseLeave?.(e, edge),
        onMouseMove: (e) => props.onEdgeMouseMove?.(e, edge),
        onKeyDown: (e) => keys(e, id, false),
      }
    },
  }
  const colorModeClass = props.forceColorMode ?? activeTheme?.scheme ?? ''
  const themeClassNames = activeTheme
    ? ['ff-theme', activeTheme.className].filter(Boolean).join(' ')
    : ''
  return (
    <FreeflowThemeScope theme={activeTheme}>
      <div
        {...htmlProps(props as unknown as Record<string, unknown>)}
        role={props.role ?? 'application'}
        ref={root}
        className={[
          shared ? 'ff-world-canvas' : 'freeflow',
          colorModeClass,
          themeClassNames,
          props.className,
        ]
          .filter(Boolean)
          .join(' ')}
        data-color-mode={
          props.forceColorMode ?? activeTheme?.scheme ?? 'system'
        }
        data-ff-theme={activeTheme?.id}
        data-ff-theme-scheme={activeTheme?.scheme}
        style={{
          ...(activeTheme ? themeStyleVariables(activeTheme) : undefined),
          width: '100%',
          height: '100%',
          position: 'relative',
          overflow: shared ? 'visible' : 'hidden',
          ...props.style,
        }}
      >
        <Canvas
          presentation={presentation}
          graph={graph}
          selectionKey={selectionKey}
          selection={[
            ...nodes
              .filter((n) => n.selected)
              .map((n) => selectionKey('node', n.id)),
            ...edges
              .filter((e) => e.selected)
              .map((e) => selectionKey('edge', e.id)),
          ]}
          onSelect={select}
          onChange={change}
          tool="select"
          snap={options.snapToGrid ?? props.snapToGrid ?? false}
          snapGrid={props.snapGrid ?? [15, 15]}
          fitView={false}
          minZoom={options.minZoom ?? props.minZoom ?? 0.5}
          maxZoom={options.maxZoom ?? props.maxZoom ?? 2}
          translateExtent={options.translateExtent ?? props.translateExtent}
          nodeExtent={options.nodeExtent ?? props.nodeExtent}
          getNodeExtent={(id) => {
            const node = originals.get(id)
            if (Array.isArray(node?.extent)) return node.extent
            if (node?.extent === 'parent' && node.parentId) {
              if (node.expandParent) return undefined
              const parent = graph.nodes.find(
                (candidate) => candidate.id === node.parentId,
              )
              if (parent)
                return [
                  [parent.x, parent.y],
                  [parent.x + parent.width, parent.y + parent.height],
                ]
            }
            return undefined
          }}
          getNodeDragHandle={(id) => originals.get(id)?.dragHandle}
          shouldExpandParent={(id) => Boolean(originals.get(id)?.expandParent)}
          panOnDrag={props.panOnDrag ?? true}
          panOnScroll={props.panOnScroll ?? false}
          zoomOnScroll={props.zoomOnScroll ?? true}
          zoomOnDoubleClick={props.zoomOnDoubleClick ?? true}
          zoomOnPinch={props.zoomOnPinch ?? true}
          preventScrolling={props.preventScrolling ?? true}
          selectionOnDrag={props.selectionOnDrag ?? false}
          selectNodesOnDrag={props.selectNodesOnDrag ?? true}
          selectionKeyCode={props.selectionKeyCode ?? 'Shift'}
          panActivationKeyCode={props.panActivationKeyCode ?? ' '}
          zoomActivationKeyCode={
            props.zoomActivationKeyCode ?? ['Meta', 'Control']
          }
          panOnScrollMode={props.panOnScrollMode ?? 'free'}
          panOnScrollSpeed={props.panOnScrollSpeed ?? 0.5}
          selectionMode={props.selectionMode ?? 'partial'}
          deleteKeyCode={
            props.deleteKeyCode === undefined
              ? ['Backspace']
              : props.deleteKeyCode
          }
          multiSelectionKeyCode={
            props.multiSelectionKeyCode ?? ['Meta', 'Control']
          }
          dragThreshold={props.nodeDragThreshold ?? 1}
          paneDragThreshold={props.paneDragThreshold ?? 0}
          autoPanOnNodeDrag={props.autoPanOnNodeDrag ?? true}
          autoPanOnConnect={props.autoPanOnConnect ?? true}
          autoPanSpeed={props.autoPanSpeed ?? 15}
          autoPanOnSelection={props.autoPanOnSelection ?? true}
          noDragClassName={props.noDragClassName ?? 'nodrag'}
          noPanClassName={props.noPanClassName ?? 'nopan'}
          noWheelClassName={props.noWheelClassName ?? 'nowheel'}
          connectionRadius={props.connectionRadius ?? 20}
          reconnectRadius={props.reconnectRadius ?? 10}
          connectionDragThreshold={props.connectionDragThreshold ?? 1}
          connectOnClick={props.connectOnClick ?? true}
          defaultViewport={props.defaultViewport ?? store.getState().viewport}
          viewport={props.viewport}
          onViewportChange={move}
          onCanvasReady={ready}
          renderNode={render}
          renderEdge={renderCustomEdge}
          connectionLineType={
            props.connectionLineType ?? ConnectionLineType.Bezier
          }
          connectionLineContainerStyle={props.connectionLineContainerStyle}
          connectionLineStyle={props.connectionLineStyle}
          connectionMode={props.connectionMode ?? 'strict'}
          renderConnectionLine={
            props.connectionLineComponent
              ? (geometry) => {
                  const Component = props.connectionLineComponent
                  const fromNode = nodes.find(
                    (node) => node.id === geometry.source,
                  )
                  if (!Component || !fromNode) return null
                  return (
                    <Component
                      connectionLineContainerStyle={
                        props.connectionLineContainerStyle
                      }
                      connectionLineStyle={props.connectionLineStyle}
                      connectionLineType={
                        props.connectionLineType ?? ConnectionLineType.Bezier
                      }
                      fromNode={fromNode}
                      fromX={geometry.fromX}
                      fromY={geometry.fromY}
                      toX={geometry.toX}
                      toY={geometry.toY}
                      fromPosition={geometry.fromPosition}
                      connectionStatus={
                        options.connection?.isValid === null ||
                        options.connection?.isValid === undefined
                          ? null
                          : options.connection.isValid
                            ? 'valid'
                            : 'invalid'
                      }
                      toNode={
                        (options.connection?.toNode?.internals.userNode as
                          N | undefined) ?? null
                      }
                      pointer={{ x: geometry.toX, y: geometry.toY }}
                    />
                  )
                }
              : undefined
          }
          handles={canvasHandles}
          customHandleNodeIds={[
            ...new Set(handles.map((handle) => handle.nodeId)),
          ]}
          edgeHandles={edgeHandles}
          onHandleConnect={connectHandles}
          onHandleReconnect={reconnectHandles}
          isValidConnection={props.isValidConnection}
          onReconnectStart={(event, edgeId, end) => {
            const edge = edgeLookup.get(edgeId)
            if (edge) props.onReconnectStart?.(event, edge, end)
          }}
          onReconnectEnd={(event, edgeId, end, connection) => {
            const edge = edgeLookup.get(edgeId)
            if (edge) props.onReconnectEnd?.(event, edge, end, connection)
          }}
          isNodeDraggable={isDraggable}
          isNodeConnectable={isConnectable}
          isNodeSelectable={(id) =>
            !locked &&
            (options.elementsSelectable ?? props.elementsSelectable) !==
              false &&
            originals.get(id)?.selectable !== false
          }
          isEdgeSelectable={(id) =>
            !locked &&
            (options.elementsSelectable ?? props.elementsSelectable) !==
              false &&
            edgeLookup.get(id)?.selectable !== false
          }
          isNodeDeletable={(id) => originals.get(id)?.deletable !== false}
          isEdgeDeletable={(id) => edgeLookup.get(id)?.deletable !== false}
          onPaneClick={props.onPaneClick}
          onPaneContextMenu={(event) => {
            props.onPaneContextMenu?.(event)
            if (event.defaultPrevented || shared) return
            event.preventDefault()
            setContextMenu({ type: 'pane', x: event.clientX, y: event.clientY })
          }}
          onPaneScroll={props.onPaneScroll}
          onPaneMouseEnter={props.onPaneMouseEnter}
          onPaneMouseMove={props.onPaneMouseMove}
          onPaneMouseLeave={props.onPaneMouseLeave}
          onNodeDragStart={(event, item, selectedItems) => {
            const node = originals.get(item.id)
            if (node)
              props.onNodeDragStart?.(
                event,
                node,
                resolveSelectedNodes(selectedItems, originals),
              )
          }}
          onNodeDrag={(event, item, selectedItems) => {
            const node = originals.get(item.id)
            if (node)
              props.onNodeDrag?.(
                event,
                node,
                resolveSelectedNodes(selectedItems, originals),
              )
          }}
          onNodeDragStop={(event, item, selectedItems) => {
            const node = originals.get(item.id)
            if (node)
              props.onNodeDragStop?.(
                event,
                node,
                resolveSelectedNodes(selectedItems, originals),
              )
          }}
          onConnectStart={(event, nodeId, handleId, handleType) =>
            props.onConnectStart?.(event, {
              nodeId,
              handleId,
              handleType: handleType as never,
            })
          }
          onConnectEnd={props.onConnectEnd}
          onClickConnectStart={(event, nodeId, handleId, handleType) =>
            props.onClickConnectStart?.(event, {
              nodeId,
              handleId,
              handleType,
            })
          }
          onClickConnectEnd={props.onClickConnectEnd}
          onMoveStart={(viewport, event) =>
            props.onMoveStart?.(event, viewport)
          }
          onMove={handleMove}
          onMoveEnd={(viewport, event) => props.onMoveEnd?.(event, viewport)}
          onBeforeDelete={async ({
            nodes: deletedNodes,
            edges: deletedEdges,
          }) => {
            if (!props.onBeforeDelete) return true
            const result = await props.onBeforeDelete({
              nodes: nodes.filter((node) =>
                deletedNodes.some((candidate) => candidate.id === node.id),
              ),
              edges: edges.filter((edge) =>
                deletedEdges.some((candidate) => candidate.id === edge.id),
              ),
            })
            if (typeof result === 'boolean') return result
            const nodeIds = new Set(result.nodes.map((node) => node.id))
            const edgeIds = new Set(result.edges.map((edge) => edge.id))
            return {
              nodes: deletedNodes.filter((node) => nodeIds.has(node.id)),
              edges: deletedEdges.filter((edge) => edgeIds.has(edge.id)),
            }
          }}
          onSelectionStart={props.onSelectionStart}
          onSelectionEnd={props.onSelectionEnd}
          onSelectionDragStart={(event, selectedItems) =>
            props.onSelectionDragStart?.(
              event,
              resolveSelectedNodes(selectedItems, originals),
            )
          }
          onSelectionDrag={(event, selectedItems) =>
            props.onSelectionDrag?.(
              event,
              resolveSelectedNodes(selectedItems, originals),
            )
          }
          onSelectionDragStop={(event, selectedItems) =>
            props.onSelectionDragStop?.(
              event,
              resolveSelectedNodes(selectedItems, originals),
            )
          }
          onSelectionContextMenu={(event, selectedItems) => {
            props.onSelectionContextMenu?.(
              event,
              resolveSelectedNodes(selectedItems, originals),
            )
            if (
              event.defaultPrevented ||
              shared ||
              props.onSelectionContextMenu
            )
              return
            event.preventDefault()
            setContextMenu({ type: 'pane', x: event.clientX, y: event.clientY })
          }}
          onNodeContextMenu={(event, item) => {
            const node = originals.get(item.id)
            if (!node) return
            props.onNodeContextMenu?.(event, node)
            if (event.defaultPrevented || shared) return
            event.preventDefault()
            setContextMenu({
              type: 'node',
              id: node.id,
              x: event.clientX,
              y: event.clientY,
            })
          }}
          onEdgeContextMenu={(event, item) => {
            const edge = edgeLookup.get(item.id)
            if (!edge) return
            props.onEdgeContextMenu?.(event, edge)
            if (event.defaultPrevented || shared) return
            event.preventDefault()
            setContextMenu({
              type: 'edge',
              id: edge.id,
              x: event.clientX,
              y: event.clientY,
            })
          }}
          onNodeClick={(event, item) => {
            const node = originals.get(item.id)
            if (node) props.onNodeClick?.(event, node)
          }}
          onNodeDoubleClick={(event, item) => {
            const node = originals.get(item.id)
            if (!node) return
            props.onNodeDoubleClick?.(event, node)
            if (
              event.defaultPrevented ||
              shared ||
              props.nodeTypes?.[item.kind]
            )
              return
            startEditNodeLabel(node)
          }}
          onEdgeClick={(event, item) => {
            const edge = edgeLookup.get(item.id)
            if (edge) props.onEdgeClick?.(event, edge)
          }}
          onEdgeDoubleClick={(event, item) => {
            const edge = edgeLookup.get(item.id)
            if (edge) props.onEdgeDoubleClick?.(event, edge)
          }}
          onInteractionChange={interactionChange}
          contextMenu={false}
          showControls={false}
          showMiniMap={false}
          showBackground={false}
          showNodeResizeControls={false}
        />
        {contextMenu && (
          <ContextMenu
            target={contextMenu}
            node={
              contextMenu.type === 'node'
                ? originals.get(contextMenu.id)
                : undefined
            }
            edge={
              contextMenu.type === 'edge'
                ? edgeLookup.get(contextMenu.id)
                : undefined
            }
            onClose={closeContextMenu}
            onEditNodeLabel={startEditNodeLabel}
            onUpdateNode={updateContextNode}
            onDuplicateNode={duplicateContextNode}
            onDeleteNode={deleteContextNode}
            onUpdateEdge={updateContextEdge}
            onDeleteEdge={deleteContextEdge}
            onAutoArrange={autoArrangeContextNodes}
            onFitView={() => void instance.fitView()}
          />
        )}
        <span
          className="freeflow__screen-reader"
          aria-live="assertive"
          aria-atomic="true"
        >
          {announcement}
        </span>
        {!props.disableKeyboardA11y && (
          <>
            <span hidden id={descriptionId + '-nodes'}>
              {String(
                props.ariaLabelConfig?.['node.a11yDescription.default'] ??
                  'Select with Enter or Space. Use arrow keys to move the node and Delete to remove it.',
              )}
            </span>
            <span hidden id={descriptionId + '-edges'}>
              {String(
                props.ariaLabelConfig?.['edge.a11yDescription.default'] ??
                  'Select with Enter or Space and delete with Delete.',
              )}
            </span>
          </>
        )}
        {!shared && !props.attributionOptions?.hideAttribution && (
          <Panel
            position={props.attributionPosition ?? 'bottom-right'}
            className="freeflow__attribution"
          >
            <span>Freeflow</span>
          </Panel>
        )}
        {props.children}
      </div>
    </FreeflowThemeScope>
  )
}
function FreeflowRoot<N extends Node = Node, E extends Edge = Edge>(
  props: FreeflowProps<N, E>,
  rootRef: ForwardedRef<HTMLDivElement>,
) {
  const existing = useContext(FlowContext)
  if (existing) return <Renderer {...props} rootRef={rootRef} />
  return (
    <FreeflowProvider
      initialWidth={props.width}
      initialHeight={props.height}
      fitView={props.fitView}
      initialMinZoom={props.minZoom}
      initialMaxZoom={props.maxZoom}
      nodeOrigin={props.nodeOrigin}
      initialFitViewOptions={props.fitViewOptions}
      initialNodes={props.nodes ?? props.defaultNodes}
      initialEdges={props.edges ?? props.defaultEdges}
    >
      <Renderer {...props} rootRef={rootRef} />
    </FreeflowProvider>
  )
}

const Freeflow = forwardRef(FreeflowRoot) as <
  N extends Node = Node,
  E extends Edge = Edge,
>(
  props: FreeflowProps<N, E>,
) => ReactElement
export default Freeflow
