import type {
  CSSProperties,
  ReactNode,
  AriaRole,
  HTMLAttributes,
  SVGAttributes,
} from 'react'
export interface Point {
  x: number
  y: number
}
export interface Rect extends Point {
  width: number
  height: number
}
export interface Viewport extends Point {
  zoom: number
}
export type CoordinateExtent = [[number, number], [number, number]]
export type NodeOrigin = [number, number]
export type KeyCode = string | string[]
export type Position = 'left' | 'right' | 'top' | 'bottom'
export const Position = {
  Left: 'left',
  Right: 'right',
  Top: 'top',
  Bottom: 'bottom',
} as const
export interface Node<
  Data extends Record<string, unknown> = Record<string, unknown>,
  Kind extends string | undefined = string | undefined,
> {
  id: string
  position: Point
  data: Data
  type?: Kind
  selected?: boolean
  hidden?: boolean
  parentId?: string
  width?: number
  height?: number
  initialWidth?: number
  initialHeight?: number
  measured?: { width?: number; height?: number }
  style?: CSSProperties
  className?: string
  dragging?: boolean
  resizing?: boolean
  draggable?: boolean
  connectable?: boolean
  ariaLabel?: string
  focusable?: boolean
  zIndex?: number
  selectable?: boolean
  deletable?: boolean
  handles?: {
    id?: string | null
    type: 'source' | 'target'
    position: Position
    x: number
    y: number
    width?: number
    height?: number
  }[]
  ariaRole?: AriaRole
  domAttributes?: Omit<
    HTMLAttributes<HTMLDivElement>,
    | 'id'
    | 'style'
    | 'className'
    | 'role'
    | 'aria-label'
    | 'defaultValue'
    | 'draggable'
    | keyof import('react').DOMAttributes<HTMLDivElement>
  >
  sourcePosition?: Position
  targetPosition?: Position
  origin?: NodeOrigin
  extent?: CoordinateExtent | 'parent'
  dragHandle?: string
  expandParent?: boolean
}
export interface Connection {
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
}
export interface EdgeLabelStyleOptions {
  labelStyle?: CSSProperties
  labelShowBg?: boolean
  labelBgStyle?: CSSProperties
  labelBgPadding?: [number, number]
  labelBgBorderRadius?: number
}

export interface Edge<
  Data extends Record<string, unknown> = Record<string, unknown>,
  Kind extends string | undefined = string | undefined,
>
  extends Connection, EdgeLabelStyleOptions {
  id: string
  type?: Kind
  className?: string
  ariaRole?: AriaRole
  domAttributes?: Omit<
    SVGAttributes<SVGGElement>,
    'id' | 'style' | 'className' | 'role' | 'dangerouslySetInnerHTML'
  >
  label?: ReactNode
  data?: Data
  selected?: boolean
  hidden?: boolean
  animated?: boolean
  style?: CSSProperties
  deletable?: boolean
  ariaLabel?: string
  focusable?: boolean
  zIndex?: number
  selectable?: boolean
  interactionWidth?: number
  reconnectable?: boolean | 'source' | 'target'
  pathOptions?: {
    curvature?: number
    offset?: number
    stepPosition?: number
    borderRadius?: number
  }
  markerStart?:
    | string
    | {
        type: string
        color?: string | null
        width?: number
        height?: number
        orient?: string
        strokeWidth?: number
        markerUnits?: 'userSpaceOnUse' | 'strokeWidth'
      }
  markerEnd?:
    | string
    | {
        type: string
        color?: string | null
        width?: number
        height?: number
        orient?: string
        strokeWidth?: number
        markerUnits?: 'userSpaceOnUse' | 'strokeWidth'
      }
}
type ElementChange<T> =
  | { type: 'remove'; id: string }
  | { type: 'add'; item: T; index?: number }
  | { type: 'replace'; id: string; item: T }
  | { type: 'select'; id: string; selected: boolean }
export type EdgeChange<E extends Edge = Edge> =
  ElementChange<E> | { type: 'data'; id: string; data: E['data'] }
export type NodeChange<N extends Node = Node> =
  | ElementChange<N>
  | { type: 'data'; id: string; data: N['data'] }
  | {
      type: 'position'
      id: string
      position?: Point
      positionAbsolute?: Point
      dragging?: boolean
    }
  | {
      type: 'dimensions'
      id: string
      dimensions?: { width: number; height: number }
      setAttributes?: boolean | 'width' | 'height'
      resizing?: boolean
    }

export const BackgroundVariant = {
  Dots: 'dots',
  Lines: 'lines',
  Cross: 'cross',
} as const
export const ConnectionLineType = {
  Bezier: 'default',
  Straight: 'straight',
  Step: 'step',
  SmoothStep: 'smoothstep',
  SimpleBezier: 'simplebezier',
} as const
export const ConnectionMode = { Strict: 'strict', Loose: 'loose' } as const
export const MarkerType = {
  Arrow: 'arrow',
  ArrowClosed: 'arrowclosed',
} as const
export const PanOnScrollMode = {
  Free: 'free',
  Vertical: 'vertical',
  Horizontal: 'horizontal',
} as const
export const ResizeControlVariant = { Line: 'line', Handle: 'handle' } as const
export const SelectionMode = { Partial: 'partial', Full: 'full' } as const
export type ConnectionLineType =
  (typeof ConnectionLineType)[keyof typeof ConnectionLineType]
export type ConnectionMode =
  (typeof ConnectionMode)[keyof typeof ConnectionMode]
export type MarkerType = (typeof MarkerType)[keyof typeof MarkerType]
export type PanOnScrollMode =
  (typeof PanOnScrollMode)[keyof typeof PanOnScrollMode]
export type ResizeControlVariant =
  (typeof ResizeControlVariant)[keyof typeof ResizeControlVariant]
export type SelectionMode = (typeof SelectionMode)[keyof typeof SelectionMode]

type CanvasControl = 'zoomIn' | 'zoomOut' | 'fitView' | 'interactive'

export interface AriaLabelConfig extends Record<
  `controls.${CanvasControl}.ariaLabel`,
  string
> {
  'node.a11yDescription.default': string
  'node.a11yDescription.keyboardDisabled': string
  'node.a11yDescription.ariaLiveMessage': (
    movement: Point & { direction: string },
  ) => string
  'edge.a11yDescription.default': string
  'controls.ariaLabel': string
  'minimap.ariaLabel': string
  'handle.ariaLabel': string
}
