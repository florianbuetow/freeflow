import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { NodeChangeset, EdgeChangeset } from './changeset'
import { lookupEdges, lookupNodes, type InternalNode } from './lookup'
import { applyEdgeChanges, applyNodeChanges } from './utils'
import type {
  Node,
  Edge,
  Viewport,
  Rect,
  Point,
  NodeChange,
  EdgeChange,
  Position,
  CoordinateExtent,
  Connection,
} from './types'
export type Updater<T> = T | ((previous: T) => T)
type ConnectionHandle = {
  nodeId: string
  id: string | null
  type: 'source' | 'target'
  position: Position
  x: number
  y: number
  width?: number
  height?: number
}
export type ConnectionState<N extends Node = Node> =
  | {
      inProgress: true
      fromNode: InternalNode<N>
      toNode: InternalNode<N> | null
      from: Point
      fromHandle: ConnectionHandle
      fromPosition: Position
      to: Point
      toHandle: ConnectionHandle | null
      toPosition: Position
      pointer: Point
      isValid: boolean | null
    }
  | {
      inProgress: false
      fromNode: null
      toNode: null
      from: null
      fromHandle: null
      fromPosition: null
      to: null
      toHandle: null
      toPosition: null
      pointer: null
      isValid: null
    }
const idleConnection: ConnectionState = {
  inProgress: false,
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
export type Elements = { nodes: Node[]; edges: Edge[] }
type StoreFitViewOptions = {
  padding?:
    | number
    | `${number}px`
    | `${number}%`
    | Partial<
        Record<
          'x' | 'y' | 'left' | 'right' | 'top' | 'bottom',
          number | `${number}px` | `${number}%`
        >
      >
  minZoom?: number
  maxZoom?: number
  includeHiddenNodes?: boolean
  nodes?: { id: string }[]
  duration?: number
  ease?: (value: number) => number
  interpolate?: 'smooth' | 'linear'
}
export type FlowSnapshot = {
  domNode?: HTMLElement | null
  internalsVersion?: number
  ariaLabelConfig?: Partial<import('./types').AriaLabelConfig>
  nodes: Node[]
  edges: Edge[]
  viewport: Viewport
  width?: number
  height?: number
  minZoom?: number
  maxZoom?: number
  nodeOrigin?: [number, number]
  nodeExtent?: [[number, number], [number, number]]
  zIndexMode?: 'auto' | 'basic' | 'manual'
  measurements?: Record<string, { width: number; height: number }>
  onNodesChange?: (changes: NodeChangeset) => void
  onEdgesChange?: (changes: EdgeChangeset) => void
  translateExtent?: [[number, number], [number, number]]
  connectionClickStartHandle?: {
    nodeId: string
    id: string | null
    type: 'source' | 'target'
  } | null
  snapToGrid?: boolean
  snapGrid?: [number, number]
  nodesDraggable?: boolean
  nodesConnectable?: boolean
  elementsSelectable?: boolean
  connectionMode?: 'strict' | 'loose'
  locked?: boolean
  connection?: ConnectionState
  paneDragging?: boolean
  userSelectionRect?: Rect | null
  flowId?: string
  noPanClassName?: string
  panZoom?: unknown | null
  nodeDragThreshold?: number
  connectionDragThreshold?: number
  userSelectionActive?: boolean
  autoPanOnNodeFocus?: boolean
  nodesFocusable?: boolean
  edgesFocusable?: boolean
  edgesReconnectable?: boolean
  elevateNodesOnSelect?: boolean
  elevateEdgesOnSelect?: boolean
  selectNodesOnDrag?: boolean
  onNodeDragStart?: (...args: never[]) => void
  onNodeDrag?: (...args: never[]) => void
  onNodeDragStop?: (...args: never[]) => void
  onSelectionDragStart?: (...args: never[]) => void
  onSelectionDrag?: (...args: never[]) => void
  onSelectionDragStop?: (...args: never[]) => void
  onMoveStart?: (
    event: MouseEvent | TouchEvent | null,
    viewport: Viewport,
  ) => void
  onMove?: (event: MouseEvent | TouchEvent | null, viewport: Viewport) => void
  onMoveEnd?: (
    event: MouseEvent | TouchEvent | null,
    viewport: Viewport,
  ) => void
  onConnect?: (connection: Connection) => void
  onConnectStart?: (
    event: ReactPointerEvent | PointerEvent,
    params: {
      nodeId: string | null
      handleId: string | null
      handleType: 'source' | 'target' | null
    },
  ) => void
  onConnectEnd?: (
    event: ReactPointerEvent,
    connection: Connection | null,
  ) => void
  onClickConnectStart?: (
    event: MouseEvent,
    params: {
      nodeId: string | null
      handleId: string | null
      handleType: 'source' | 'target' | null
    },
  ) => void
  onClickConnectEnd?: (event: MouseEvent, connection: Connection | null) => void
  connectOnClick?: boolean
  defaultEdgeOptions?: Partial<Edge>
  fitViewQueued?: boolean
  fitViewOptions?: StoreFitViewOptions
  onNodesDelete?: (...args: never[]) => void
  onEdgesDelete?: (...args: never[]) => void
  onDelete?: (...args: never[]) => void
  onError?: (id: string, message: string) => void
  onViewportChange?: (viewport: Viewport) => void
  onBeforeDelete?: (...args: never[]) => unknown
  ariaLiveMessage?: string
  autoPanOnConnect?: boolean
  autoPanOnNodeDrag?: boolean
  autoPanSpeed?: number
  connectionRadius?: number
  isValidConnection?: (connection: Connection | Edge) => boolean
  debug?: boolean
}
export type NodesStore = ReturnType<typeof lookupNodes>
export type EdgesStore = ReturnType<typeof lookupEdges>
export type ViewportStore = {
  transform: [number, number, number]
  width: number
  height: number
  paneDragging: boolean
}
export type ConnectionStore<N extends Node = Node> = {
  connection: ConnectionState<N>
  connectionClickStartHandle: NonNullable<
    FlowSnapshot['connectionClickStartHandle']
  > | null
}
export type SelectionStore = { userSelectionRect: Rect | null }

const infiniteExtent: CoordinateExtent = [
  [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY],
  [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY],
]

export type Camera = {
  fitView: () => void
  setViewport: (vp: Viewport) => void
  getViewport: () => Viewport
}
export function createFlowStore(initial: FlowSnapshot) {
  let state = initial
  const listeners = new Set<() => void>()
  const store = {
    nodeMiddleware: new Set<(changes: NodeChange[]) => NodeChange[]>(),
    edgeMiddleware: new Set<(changes: EdgeChange[]) => EdgeChange[]>(),
    deleteHooks: undefined as
      | {
          before?: (items: Elements) => Promise<Elements | boolean>
          after: (items: Elements) => void
        }
      | undefined,
    controlledNodes: false,
    controlledEdges: false,
    root: null as HTMLElement | null,
    camera: null as Camera | null,
    getState: () => state,
    setState: (patch: Partial<FlowSnapshot>) => {
      if (
        Object.entries(patch).every(
          ([k, v]) => state[k as keyof FlowSnapshot] === v,
        )
      )
        return
      state = { ...state, ...patch }
      for (const listener of listeners) listener()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    commitNodeChanges: (input: NodeChange[]) => {
      const changes = Array.from(store.nodeMiddleware).reduce(
        (out, fn) => fn(out),
        input,
      )
      if (!changes.length) return
      if (state.debug) console.debug('Node changes', changes)
      if (!store.controlledNodes) {
        store.setState({ nodes: applyNodeChanges(changes, state.nodes) })
      }
      state.onNodesChange?.(new NodeChangeset(changes))
    },
    commitEdgeChanges: (input: EdgeChange[]) => {
      const changes = Array.from(store.edgeMiddleware).reduce(
        (out, fn) => fn(out),
        input,
      )
      if (!changes.length) return
      if (state.debug) console.debug('Edge changes', changes)
      if (!store.controlledEdges) {
        store.setState({ edges: applyEdgeChanges(changes, state.edges) })
      }
      state.onEdgesChange?.(new EdgeChangeset(changes))
    },
    setNodes: (update: Updater<Node[]>) => {
      const previous = pendingNodes ?? state.nodes
      const next = typeof update === 'function' ? update(previous) : update
      pendingNodes = next
      queueMicrotask(() => {
        if (pendingNodes === next) pendingNodes = null
      })
      const before = new Map(previous.map((n) => [n.id, n]))
      const after = new Set(next.map((n) => n.id))
      const changes: NodeChange[] = previous
        .filter((n) => !after.has(n.id))
        .map((n) => ({ type: 'remove', id: n.id }))
      for (const node of next) {
        const old = before.get(node.id)
        if (node === old) continue
        changes.push(
          old
            ? { type: 'replace', id: node.id, item: node }
            : { type: 'add', item: node },
        )
      }
      store.commitNodeChanges(changes)
    },
    setEdges: (update: Updater<Edge[]>) => {
      const previous = pendingEdges ?? state.edges
      const next = typeof update === 'function' ? update(previous) : update
      pendingEdges = next
      queueMicrotask(() => {
        if (pendingEdges === next) pendingEdges = null
      })
      const before = new Map(previous.map((e) => [e.id, e]))
      const after = new Set(next.map((e) => e.id))
      const changes: EdgeChange[] = previous
        .filter((e) => !after.has(e.id))
        .map((e) => ({ type: 'remove', id: e.id }))
      for (const edge of next) {
        const old = before.get(edge.id)
        if (edge === old) continue
        changes.push(
          old
            ? { type: 'replace', id: edge.id, item: edge }
            : { type: 'add', item: edge },
        )
      }
      store.commitEdgeChanges(changes)
    },
  }
  let pendingNodes: Node[] | null = null
  let pendingEdges: Edge[] | null = null
  function slice<T>(getState: () => T, write: (patch: Partial<T>) => void) {
    const initialSlice = getState()
    return {
      getState,
      getInitialState: () => initialSlice,
      setState: (next: Partial<T> | ((prev: T) => Partial<T>)) =>
        write(typeof next === 'function' ? next(getState()) : next),
      subscribe: (listener: (current: T, previous: T) => void) => {
        let previous = getState()
        return store.subscribe(() => {
          const current = getState()
          if (current !== previous) {
            const last = previous
            previous = current
            listener(current, last)
          }
        })
      },
    }
  }
  const emitNodeChanges = (changes: NodeChange[]) =>
    store.commitNodeChanges(changes)
  const emitEdgeChanges = (changes: EdgeChange[]) =>
    store.commitEdgeChanges(changes)
  const selectNodes = (ids: Set<string>, active: boolean) =>
    emitNodeChanges(
      state.nodes
        .filter((n) => ids.has(n.id) && !!n.selected !== active)
        .map((n) => ({ type: 'select', id: n.id, selected: active })),
    )
  const selectEdges = (ids: Set<string>, active: boolean) =>
    emitEdgeChanges(
      state.edges
        .filter((e) => ids.has(e.id) && !!e.selected !== active)
        .map((e) => ({ type: 'select', id: e.id, selected: active })),
    )
  const unselectNodesAndEdges = (items?: Partial<Elements>) => {
    selectNodes(new Set((items?.nodes ?? state.nodes).map((n) => n.id)), false)
    selectEdges(new Set((items?.edges ?? state.edges).map((e) => e.id)), false)
  }
  const camera = (vp: Viewport) => {
    const previous = store.camera?.getViewport() ?? state.viewport
    state.onMoveStart?.(null, previous)
    if (store.camera) store.camera.setViewport(vp)
    else {
      store.setState({ viewport: vp })
      state.onViewportChange?.(vp)
      state.onMove?.(null, vp)
    }
    state.onMoveEnd?.(null, store.camera?.getViewport() ?? vp)
  }
  const actions = {
    setNodes: (nodes: Node[]) => store.setState({ nodes }),
    setEdges: (edges: Edge[]) => store.setState({ edges }),
    emitNodeChanges,
    emitEdgeChanges,
    setDefaultNodesAndEdges: (nodes?: Node[], edges?: Edge[]) =>
      store.setState({ ...(nodes && { nodes }), ...(edges && { edges }) }),
    setMinZoom: (minZoom: number) => store.setState({ minZoom }),
    setMaxZoom: (maxZoom: number) => store.setState({ maxZoom }),
    setTranslateExtent: (
      translateExtent: NonNullable<FlowSnapshot['translateExtent']>,
    ) => store.setState({ translateExtent }),
    setNodeExtent: (nodeExtent: NonNullable<FlowSnapshot['nodeExtent']>) =>
      store.setState({ nodeExtent }),
    addSelectedNodes: (ids: string[]) => selectNodes(new Set(ids), true),
    addSelectedEdges: (ids: string[]) => selectEdges(new Set(ids), true),
    unselectNodesAndEdges,
    resetSelectedElements: () => unselectNodesAndEdges(),
    updateConnection: (connection: ConnectionState) =>
      store.setState({ connection }),
    cancelConnection: () =>
      store.setState({
        connection: idleConnection,
        connectionClickStartHandle: null,
      }),
    updateConnectionClickStart: (
      connectionClickStartHandle: FlowSnapshot['connectionClickStartHandle'],
    ) => store.setState({ connectionClickStartHandle }),
    updateNodeInternals: (
      updates: Map<string, { nodeElement: HTMLElement }>,
      params?: { triggerFitView: boolean },
    ) => {
      const measurements = { ...state.measurements }
      for (const [id, { nodeElement }] of updates)
        measurements[id] = {
          width: nodeElement.offsetWidth,
          height: nodeElement.offsetHeight,
        }
      store.setState({
        measurements,
        internalsVersion: (state.internalsVersion ?? 0) + 1,
      })
      if (params?.triggerFitView) store.camera?.fitView()
    },
    updateNodePositions: (
      updates: Map<string, { position: Point }>,
      dragging = false,
    ) =>
      emitNodeChanges(
        Array.from(updates, ([id, n]) => ({
          type: 'position',
          id,
          position: n.position,
          dragging,
        })),
      ),
    setCenter: async (
      x: number,
      y: number,
      options: {
        zoom?: number
        duration?: number
        ease?: (value: number) => number
        interpolate?: 'smooth' | 'linear'
      } = {},
    ) => {
      if (!store.camera) return false
      const zoom = options.zoom ?? state.viewport.zoom
      camera({
        x: (store.root?.clientWidth ?? state.width ?? 0) / 2 - x * zoom,
        y: (store.root?.clientHeight ?? state.height ?? 0) / 2 - y * zoom,
        zoom,
      })
      return true
    },
    panBy: async (delta: Point) => {
      if (!store.camera) return false
      camera({
        ...state.viewport,
        x: state.viewport.x + delta.x,
        y: state.viewport.y + delta.y,
      })
      return true
    },
    reset: () => {
      const old = state
      state = initial
      if (old !== state) for (const listener of listeners) listener()
    },
  }
  const makeOptions = () => {
    const {
      nodes: _nodes,
      edges: _edges,
      viewport: _viewport,
      ...snapshot
    } = state
    return {
      flowId: '1',
      noPanClassName: 'nopan',
      panZoom: null,
      minZoom: 0.5,
      maxZoom: 2,
      translateExtent: infiniteExtent,
      nodeExtent: infiniteExtent,
      nodeOrigin: [0, 0] as [number, number],
      nodeDragThreshold: 1,
      connectionDragThreshold: 1,
      userSelectionActive: false,
      connectionMode: 'strict' as const,
      snapToGrid: false,
      snapGrid: [15, 15] as [number, number],
      nodesDraggable: true,
      autoPanOnNodeFocus: true,
      nodesConnectable: true,
      nodesFocusable: true,
      edgesFocusable: true,
      edgesReconnectable: true,
      elementsSelectable: true,
      elevateNodesOnSelect: true,
      elevateEdgesOnSelect: true,
      selectNodesOnDrag: true,
      connectOnClick: true,
      fitViewQueued: false,
      ariaLiveMessage: '',
      autoPanOnConnect: true,
      autoPanOnNodeDrag: true,
      autoPanSpeed: 15,
      connectionRadius: 20,
      debug: false,
      ariaLabelConfig: {},
      zIndexMode: 'basic' as const,
      ...snapshot,
      ...actions,
    }
  }
  let optionsBase = state,
    options = makeOptions()
  const getOptions = () => {
    if (optionsBase !== state) {
      optionsBase = state
      options = makeOptions()
    }
    return options
  }
  let measurements = state.measurements,
    origin = state.nodeOrigin
  let ns = lookupNodes(state.nodes, origin, measurements),
    es = lookupEdges(state.edges)
  let lastViewport: ViewportStore | undefined,
    lastConnection: ConnectionStore | undefined,
    lastSelection: SelectionStore | undefined
  function viewportState(): ViewportStore {
    const { x, y, zoom } = state.viewport,
      width = store.root?.clientWidth ?? state.width ?? 0,
      height = store.root?.clientHeight ?? state.height ?? 0,
      paneDragging = !!state.paneDragging
    if (
      !lastViewport ||
      lastViewport.width !== width ||
      lastViewport.height !== height ||
      lastViewport.paneDragging !== paneDragging ||
      lastViewport.transform[0] !== x ||
      lastViewport.transform[1] !== y ||
      lastViewport.transform[2] !== zoom
    )
      lastViewport = { width, height, paneDragging, transform: [x, y, zoom] }
    return lastViewport
  }
  function connectionState(): ConnectionStore {
    const connection = state.connection ?? idleConnection,
      connectionClickStartHandle = state.connectionClickStartHandle ?? null
    if (
      !lastConnection ||
      lastConnection.connection !== connection ||
      lastConnection.connectionClickStartHandle !== connectionClickStartHandle
    )
      lastConnection = { connection, connectionClickStartHandle }
    return lastConnection
  }
  function selectionState(): SelectionStore {
    const userSelectionRect = state.userSelectionRect ?? null
    if (!lastSelection || lastSelection.userSelectionRect !== userSelectionRect)
      lastSelection = { userSelectionRect }
    return lastSelection
  }
  const slices = {
    nodesStore: slice(
      () => {
        if (
          ns.nodes !== state.nodes ||
          measurements !== state.measurements ||
          origin !== state.nodeOrigin
        ) {
          measurements = state.measurements
          origin = state.nodeOrigin
          ns = lookupNodes(state.nodes, origin, measurements)
        }
        return ns
      },
      (p) => {
        if (p.nodes) store.setState({ nodes: p.nodes })
      },
    ),
    edgesStore: slice(
      () => {
        if (es.edges !== state.edges) es = lookupEdges(state.edges)
        return es
      },
      (p) => {
        if (p.edges) store.setState({ edges: p.edges })
      },
    ),
    viewportStore: slice(viewportState, (p) => {
      if (p.transform)
        camera({ x: p.transform[0], y: p.transform[1], zoom: p.transform[2] })
      store.setState({
        ...(p.width !== undefined && { width: p.width }),
        ...(p.height !== undefined && { height: p.height }),
        ...(p.paneDragging !== undefined && { paneDragging: p.paneDragging }),
      })
    }),
    connectionStore: slice(connectionState, (p) => store.setState(p)),
    selectionStore: slice(selectionState, (p) => store.setState(p)),
    optionsStore: slice(getOptions, (p) => store.setState(p)),
  }
  return Object.assign(store, slices)
}
type BaseFlowStore = ReturnType<typeof createFlowStore>
export type FlowStore<N extends Node = Node, E extends Edge = Edge> = Omit<
  BaseFlowStore,
  'getState' | 'nodesStore' | 'edgesStore' | 'connectionStore'
> & {
  getState: () => Omit<FlowSnapshot, 'nodes' | 'edges'> & {
    nodes: N[]
    edges: E[]
  }
  nodesStore: Omit<BaseFlowStore['nodesStore'], 'getState'> & {
    getState: () => ReturnType<typeof lookupNodes<N>>
  }
  edgesStore: Omit<BaseFlowStore['edgesStore'], 'getState'> & {
    getState: () => ReturnType<typeof lookupEdges<E>>
  }
  connectionStore: Omit<BaseFlowStore['connectionStore'], 'getState'> & {
    getState: () => ConnectionStore<N>
  }
}
export const FlowContext = createContext<FlowStore | null>(null)
export function useFreeflowStoreApi<
  N extends Node = Node,
  E extends Edge = Edge,
>(): FlowStore<N, E> {
  const store = useContext(FlowContext)
  if (!store) throw new Error('A flow provider is required')
  return store as FlowStore<N, E>
}
export function useStore<T>(selector: (state: FlowSnapshot) => T) {
  const store = useFreeflowStoreApi()
  const cached = useRef<
    { state: FlowSnapshot; value: T; selector: typeof selector } | undefined
  >(undefined)
  const getSlice = useMemo(() => {
    return () => {
      const state = store.getState()
      if (
        !cached.current ||
        state !== cached.current.state ||
        selector !== cached.current.selector
      ) {
        cached.current = { state, value: selector(state), selector }
      }
      return cached.current.value
    }
  }, [store, selector])
  return useSyncExternalStore(store.subscribe, getSlice, getSlice)
}
export function useNodes<N extends Node = Node>() {
  return useStore((s) => s.nodes) as N[]
}
export function useNode<N extends Node = Node>(id: string) {
  return useStore((s) => s.nodes.find((n) => n.id === id)) as N | undefined
}
export function useEdges<E extends Edge = Edge>() {
  return useStore((s) => s.edges) as E[]
}
export function useEdge<E extends Edge = Edge>(id: string) {
  return useStore((s) => s.edges.find((e) => e.id === id)) as E | undefined
}
export function useViewport() {
  return useStore((s) => s.viewport)
}
