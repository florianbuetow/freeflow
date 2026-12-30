import type {
  ComponentProps,
  ComponentType,
  CSSProperties,
  MouseEvent,
} from 'react'
import type {
  Edge,
  EdgeLabelStyleOptions,
  Node,
  Rect,
  NodeChange,
  EdgeChange,
  Connection,
  Viewport,
  Position,
  Point,
} from './types'
import type {
  FreeflowProps,
  NodeProps,
  EdgeProps,
  ConnectionLineComponentProps,
} from './Freeflow'
import type { NodeChangeset, EdgeChangeset } from './changeset'
import type {
  FreeflowInstance,
  FitViewOptions,
  ViewportOptions,
} from './instance'
import type { FlowStore } from './store'
import type {
  NodeResizeControlProps,
  NodeToolbar,
  EdgeToolbar,
  NodeResizer,
} from './nodeComponents'
import type {
  Background,
  Panel,
  EdgeLabelRenderer,
  ControlButton,
} from './components'
import type { getBezierPath, getSmoothStepPath, getStraightPath } from './paths'
import type {
  useNodeConnections,
  useNodesInitialized,
  useOnSelectionChange,
  useOnViewportChange,
} from './hooks'
type RendererRegistry<Props> = Record<
  string,
  ComponentType<Props & { data: any; type: any }>
>
export type NodeTypes = RendererRegistry<NodeProps>
export type EdgeTypes = RendererRegistry<EdgeProps>
export type OnNodesChange<N extends Node = Node> = (
  changes: NodeChangeset<N>,
) => void
export type OnEdgesChange<E extends Edge = Edge> = (
  changes: EdgeChangeset<E>,
) => void
export type OnNodesDelete<N extends Node = Node> = (nodes: N[]) => void
export type OnEdgesDelete<E extends Edge = Edge> = (edges: E[]) => void
export type OnSelectionChangeParams<
  N extends Node = Node,
  E extends Edge = Edge,
> = { nodes: N[]; edges: E[] }
export type OnSelectionChangeFunc<
  N extends Node = Node,
  E extends Edge = Edge,
> = (selection: OnSelectionChangeParams<N, E>) => void
export type OnDelete<
  N extends Node = Node,
  E extends Edge = Edge,
> = OnSelectionChangeFunc<N, E>
export type OnBeforeDelete<
  N extends Node = Node,
  E extends Edge = Edge,
> = NonNullable<FreeflowProps<N, E>['onBeforeDelete']>
export type OnInit<N extends Node = Node, E extends Edge = Edge> = (
  instance: FreeflowInstance<N, E>,
) => void
export type OnConnect = (connection: Connection) => void
export type IsValidConnection = (connection: Connection | Edge) => boolean
export type OnReconnect<E extends Edge = Edge> = (
  edge: E,
  connection: Connection,
) => void
export type OnConnectStart = NonNullable<FreeflowProps['onConnectStart']>
export type OnConnectEnd = NonNullable<FreeflowProps['onConnectEnd']>
export type OnConnectStartParams = Parameters<OnConnectStart>[1]
export type OnError = (id: string, message: string) => void
export type OnMove = NonNullable<FreeflowProps['onMove']>
export type OnMoveStart = NonNullable<FreeflowProps['onMoveStart']>
export type OnMoveEnd = NonNullable<FreeflowProps['onMoveEnd']>
export type NodeMouseHandler<N extends Node = Node> = (
  event: MouseEvent,
  node: N,
) => void
export type EdgeMouseHandler<E extends Edge = Edge> = (
  event: MouseEvent,
  edge: E,
) => void
export type OnNodeDrag<N extends Node = Node> = NonNullable<
  FreeflowProps<N>['onNodeDrag']
>
export type SelectionDragHandler<N extends Node = Node> = (
  event: MouseEvent,
  nodes: N[],
) => void
export type Dimensions = Pick<Rect, 'width' | 'height'>
export type Point3D = { x: number; y: number; z: number }
export type Box = { x: number; y: number; x2: number; y2: number }
export type Transform = [x: number, y: number, zoom: number]
export type SnapGrid = [number, number]
export type SelectionRect = Rect
export type ColorMode = 'light' | 'dark' | 'system'
export type ZIndexMode = 'auto' | 'basic' | 'manual'
export type Align = 'start' | 'center' | 'end'
export type HandleType = 'source' | 'target'
export type NodeHandle = {
  id?: string | null
  type: HandleType
  position: Position
  x: number
  y: number
  width?: number
  height?: number
}
export type HandleBounds = NodeHandle & { nodeId: string }
export type NodeResizerProps = ComponentProps<typeof NodeResizer>
export type NodeToolbarProps = ComponentProps<typeof NodeToolbar>
export type EdgeToolbarProps = ComponentProps<typeof EdgeToolbar>
export type ControlPosition = NonNullable<NodeResizeControlProps['position']>
export type ControlLinePosition = 'left' | 'right' | 'top' | 'bottom'
export type ResizeControlProps = NodeResizeControlProps
export type ResizeControlLineProps = NodeResizeControlProps & {
  position?: ControlLinePosition
}
export type OnResize = NonNullable<NodeResizeControlProps['onResize']>
export type OnResizeStart = NonNullable<NodeResizeControlProps['onResizeStart']>
export type OnResizeEnd = NonNullable<NodeResizeControlProps['onResizeEnd']>
export type ShouldResize = NonNullable<NodeResizeControlProps['shouldResize']>
export type ResizeDragEvent = Parameters<OnResize>[0]
export type ResizeParamsWithDirection = Parameters<OnResize>[1]
export type BackgroundProps = ComponentProps<typeof Background>
export type PanelProps = ComponentProps<typeof Panel>
export type ControlButtonProps = ComponentProps<typeof ControlButton>
export type EdgeLabelRendererProps = ComponentProps<typeof EdgeLabelRenderer>
export type DefaultEdgeOptions<E extends Edge = Edge> = Partial<
  Omit<E, 'id' | 'source' | 'target'>
>
export type EdgeMarker = Exclude<NonNullable<Edge['markerEnd']>, string>
export type EdgeMarkerType = NonNullable<Edge['markerEnd']>
export type ConnectionLineComponent<N extends Node = Node> = ComponentType<
  ConnectionLineComponentProps<N>
>
export type BuiltInNode = Node<
  Record<string, unknown>,
  'default' | 'input' | 'output' | 'group'
>
export type BuiltInEdge = Edge
export type { AttributionOptions } from './presentation'
export type FreeflowJsonObject<N extends Node = Node, E extends Edge = Edge> = {
  nodes: N[]
  edges: E[]
  viewport: Viewport
}
export type FreeflowStoreApi<
  N extends Node = Node,
  E extends Edge = Edge,
> = Pick<
  FlowStore<N, E>,
  | 'optionsStore'
  | 'viewportStore'
  | 'connectionStore'
  | 'nodesStore'
  | 'edgesStore'
  | 'selectionStore'
>
type BaseFreeflowState = ReturnType<FlowStore['optionsStore']['getState']>
export type DeleteElementsOptions<
  N extends Node = Node,
  E extends Edge = Edge,
> = Parameters<FreeflowInstance<N, E>['deleteElements']>[0]
export type FitBoundsOptions = FitViewOptions
export type FitBounds = FreeflowInstance['fitBounds']
export type FitView = FreeflowInstance['fitView']
export type SetViewport = FreeflowInstance['setViewport']
export type SetCenter = FreeflowInstance['setCenter']
export type SetCenterOptions = ViewportOptions & { zoom?: number }
export type ViewportHelperFunctionOptions = ViewportOptions
export type GetBezierPathParams = Parameters<typeof getBezierPath>[0]
export type GetSmoothStepPathParams = Parameters<typeof getSmoothStepPath>[0]
export type GetStraightPathParams = Parameters<typeof getStraightPath>[0]
export type BezierPathOptions = Pick<GetBezierPathParams, 'curvature'>
export type SmoothStepPathOptions = Pick<
  GetSmoothStepPathParams,
  'borderRadius' | 'offset' | 'stepPosition'
>
export type AddChange<T extends Node | Edge> = {
  type: 'add'
  item: T
  index?: number
}
export type ReplaceChange<T extends Node | Edge> = {
  type: 'replace'
  id: string
  item: T
}
export type RemoveChange = Extract<EdgeChange, { type: 'remove' }>
export type SelectionChange = Extract<EdgeChange, { type: 'select' }>
export type PositionChange = Extract<NodeChange, { type: 'position' }>
export type DimensionChange = Extract<NodeChange, { type: 'dimensions' }>
export type UseNodeConnectionsParams = NonNullable<
  Parameters<typeof useNodeConnections>[0]
>
export type UseNodesInitializedOptions = NonNullable<
  Parameters<typeof useNodesInitialized>[0]
>
export type UseOnSelectionChangeOptions = Parameters<
  typeof useOnSelectionChange
>[0]
export type UseOnViewportChangeOptions = Parameters<
  typeof useOnViewportChange
>[0]

export type EdgeLabelOptions = Pick<Edge, 'label'> & EdgeLabelStyleOptions
export type EdgeComponentProps = Pick<
  EdgeProps,
  | 'sourceX'
  | 'sourceY'
  | 'targetX'
  | 'targetY'
  | 'sourcePosition'
  | 'targetPosition'
> &
  EdgeLabelOptions & {
    id?: string
    markerStart?: string
    markerEnd?: string
    interactionWidth?: number
    style?: CSSProperties
    sourceHandleId?: string | null
    targetHandleId?: string | null
  }
export type EdgeComponentWithPathOptions<PathOptions> = EdgeComponentProps & {
  pathOptions?: PathOptions
}
export type BezierEdgeProps = EdgeComponentWithPathOptions<BezierPathOptions>
export type SimpleBezierEdgeProps = EdgeComponentProps
export type SmoothStepEdgeProps =
  EdgeComponentWithPathOptions<SmoothStepPathOptions>
export type StepEdgeProps = EdgeComponentWithPathOptions<SmoothStepPathOptions>
export type StraightEdgeProps = EdgeComponentProps

export type NoConnection = Extract<
  import('./store').ConnectionState,
  { inProgress: false }
>
export type ConnectionInProgress<N extends Node = Node> = {
  inProgress: true
  isValid: boolean | null
  from: import('./types').Point
  fromHandle: HandleBounds
  fromPosition: Position
  fromNode: N
  to: import('./types').Point
  toHandle: HandleBounds | null
  toPosition: Position
  toNode: N | null
  pointer: import('./types').Point
}
export type FinalConnectionState<N extends Node = Node> = {
  isValid: boolean | null
  from: import('./types').Point | null
  fromHandle: HandleBounds | null
  fromPosition: Position | null
  fromNode: N | null
  to: import('./types').Point | null
  toHandle: HandleBounds | null
  toPosition: Position | null
  toNode: N | null
  pointer: import('./types').Point | null
}
export type GetMiniMapNodeAttribute<N extends Node = Node> = (
  node: N,
) => string | undefined
export type MiniMapNodes<N extends Node = Node> = {
  nodeColor?: string | GetMiniMapNodeAttribute<N>
  nodeStrokeColor?: string | GetMiniMapNodeAttribute<N>
  nodeClassName?: string | GetMiniMapNodeAttribute<N>
  nodeBorderRadius?: number
  nodeStrokeWidth?: number
  nodeComponent?: ComponentType<import('./components').MiniMapNodeProps>
  onClick?: (event: MouseEvent, nodeId: string) => void
}
export type OnSelectionDrag<N extends Node = Node> = SelectionDragHandler<N>
export type UnselectNodesAndEdgesParams<
  N extends Node = Node,
  E extends Edge = Edge,
> = { nodes?: N[]; edges?: E[] }
export type ViewportHelperFunctions = Pick<
  FreeflowInstance,
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomTo'
  | 'getZoom'
  | 'setViewport'
  | 'getViewport'
  | 'setCenter'
  | 'fitBounds'
  | 'screenToFlowPosition'
  | 'flowToScreenPosition'
>
export type GeneralHelpers<N extends Node = Node, E extends Edge = Edge> = Omit<
  FreeflowInstance<N, E>,
  keyof ViewportHelperFunctions
>
export type FreeflowActions<
  N extends Node = Node,
  E extends Edge = Edge,
> = Pick<
  BaseFreeflowState,
  | 'addSelectedNodes'
  | 'addSelectedEdges'
  | 'resetSelectedElements'
  | 'setMinZoom'
  | 'setMaxZoom'
  | 'setTranslateExtent'
  | 'setNodeExtent'
  | 'cancelConnection'
  | 'reset'
  | 'panBy'
> & {
  setNodes: (nodes: N[]) => void
  setEdges: (edges: E[]) => void
  setDefaultNodesAndEdges: (nodes?: N[], edges?: E[]) => void
  updateNodeInternals: (
    updates: Map<string, { nodeElement: HTMLElement }>,
    params?: { triggerFitView: boolean },
  ) => void
  updateNodePositions: (
    updates: Map<string, { position: Point }>,
    dragging?: boolean,
  ) => void
  unselectNodesAndEdges: (params?: UnselectNodesAndEdgesParams<N, E>) => void
  updateConnection: (connection: import('./store').ConnectionState<N>) => void
  updateConnectionClickStart: (
    handle: import('./store').ConnectionStore['connectionClickStartHandle'],
  ) => void
  emitNodeChanges: (changes: NodeChange<N>[]) => void
  emitEdgeChanges: (changes: EdgeChange<E>[]) => void
  setCenter: FreeflowInstance<N, E>['setCenter']
}
export type FreeflowState<N extends Node = Node, E extends Edge = Edge> = Omit<
  BaseFreeflowState,
  keyof FreeflowActions
> &
  FreeflowActions<N, E>
export type FreeflowStore<
  N extends Node = Node,
  E extends Edge = Edge,
> = FreeflowState<N, E>
export type FitViewParams<N extends Node = Node> = {
  nodes: Map<string, import('./lookup').InternalNode<N>>
  width: number
  height: number
  panZoom: unknown
  minZoom: number
  maxZoom: number
}
export type NodeWrapperProps<N extends Node = Node> = {
  id: string
  nodesConnectable: boolean
  elementsSelectable: boolean
  nodesDraggable: boolean
  nodesFocusable: boolean
  nodeTypes?: NodeTypes
  onClick?: NodeMouseHandler<N>
  onDoubleClick?: NodeMouseHandler<N>
}
export type EdgeWrapperProps<E extends Edge = Edge> = {
  id: string
  edgesFocusable: boolean
  edgesReconnectable: boolean
  elementsSelectable: boolean
  edgeTypes?: EdgeTypes
  onClick?: EdgeMouseHandler<E>
  onDoubleClick?: EdgeMouseHandler<E>
}
