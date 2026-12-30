import { ConnectorButton } from './canvas/ConnectorButton'
import {
  useContext,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { Position, Rect } from './types'
import {
  EdgeRuntimeContext,
  NodeRuntimeContext,
  type EdgeRuntime,
  type NodeRuntime,
} from './nodeContext'

export function NodeRuntimeProvider({
  value,
  children,
}: {
  value: NodeRuntime
  children: ReactNode
}) {
  return (
    <NodeRuntimeContext.Provider value={value}>
      {children}
    </NodeRuntimeContext.Provider>
  )
}

export function EdgeRuntimeProvider({
  value,
  children,
}: {
  value: EdgeRuntime
  children: ReactNode
}) {
  return (
    <EdgeRuntimeContext.Provider value={value}>
      {children}
    </EdgeRuntimeContext.Provider>
  )
}

export type HandleProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'id' | 'type' | 'style'
> & {
  style?: Pick<
    CSSProperties,
    'top' | 'left' | 'bottom' | 'right' | 'width' | 'height' | 'backgroundColor'
  >
  id?: string | null
  type: 'source' | 'target'
  position: Position
  isConnectable?: boolean
}

function positionStyle(position: Position): CSSProperties {
  switch (position) {
    case 'left':
      return {
        left: 'var(--ff-port-offset, 0px)',
        top: '50%',
        transform: 'translate(-50%, -50%)',
      }
    case 'right':
      return {
        right: 'var(--ff-port-offset, 0px)',
        top: '50%',
        transform: 'translate(50%, -50%)',
      }
    case 'top':
      return { left: '50%', top: 0, transform: 'translate(-50%, -50%)' }
    case 'bottom':
      return { left: '50%', bottom: 0, transform: 'translate(-50%, 50%)' }
  }
}

export function Handle({
  id = null,
  type,
  position,
  isConnectable = true,
  style,
  className = '',
  ...props
}: HandleProps) {
  const runtime = useContext(NodeRuntimeContext)
  if (!runtime) throw new Error('Handle must be rendered inside a custom node')
  const { backgroundColor, ...placement } = style ?? {}
  const portColor = backgroundColor
    ? { '--ff-port-color': backgroundColor }
    : {}
  const enabled = runtime.connectable && isConnectable && !props.disabled
  const active = runtime.activeHandle
  const connecting =
    active?.nodeId === runtime.nodeId &&
    active.type === type &&
    active.id === id
  return (
    <ConnectorButton
      type="button"
      {...props}
      className={`freeflow__handle freeflow__handle-${position} ${className}`}
      aria-label={props['aria-label'] ?? `${type} handle ${id ?? ''}`.trim()}
      data-flow-handle=""
      data-connecting={connecting || undefined}
      data-node-id={runtime.nodeId}
      data-handle-id={id ?? ''}
      data-handle-type={type}
      data-handle-position={position}
      disabled={!enabled}
      style={{
        ...positionStyle(position),
        ...placement,
        ...portColor,
      }}
    />
  )
}

export type ResizeParams = Rect
export type NodeResizeControlProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'id'
> & {
  nodeId?: string
  controlId?: string
  position?:
    | 'top-left'
    | 'top'
    | 'top-right'
    | 'right'
    | 'bottom-right'
    | 'bottom'
    | 'bottom-left'
    | 'left'
  variant?: 'handle' | 'line'
  minWidth?: number
  minHeight?: number
  maxWidth?: number
  maxHeight?: number
  keepAspectRatio?: boolean
  shouldResize?: (
    event: PointerEvent | ReactPointerEvent,
    params: ResizeParams,
  ) => boolean
  onResizeStart?: (
    event: PointerEvent | ReactPointerEvent,
    params: ResizeParams,
  ) => void
  onResize?: (
    event: PointerEvent | ReactPointerEvent,
    params: ResizeParams,
  ) => void
  onResizeEnd?: (
    event: PointerEvent | ReactPointerEvent,
    params: ResizeParams,
  ) => void
}

function resizePositionStyle(
  position: NonNullable<NodeResizeControlProps['position']>,
  variant: 'handle' | 'line',
): CSSProperties {
  const horizontal = position === 'top' || position === 'bottom'
  const vertical = position === 'left' || position === 'right'
  if (variant === 'line' || horizontal || vertical) {
    if (horizontal)
      return {
        left: 0,
        right: 0,
        [position]: -2,
        height: 4,
        cursor: 'ns-resize',
      }
    if (vertical)
      return {
        top: 0,
        bottom: 0,
        [position]: -2,
        width: 4,
        cursor: 'ew-resize',
      }
  }
  const [verticalSide, horizontalSide] = position.split('-') as [
    'top' | 'bottom',
    'left' | 'right',
  ]
  return {
    [verticalSide]: -5,
    [horizontalSide]: -5,
    width: 11,
    height: 11,
    cursor:
      position === 'top-left' || position === 'bottom-right'
        ? 'nwse-resize'
        : 'nesw-resize',
  }
}

export function NodeResizeControl({
  children,
  style,
  className,
  minWidth = 10,
  minHeight = 10,
  maxWidth = Number.POSITIVE_INFINITY,
  maxHeight = Number.POSITIVE_INFINITY,
  nodeId,
  controlId,
  position = 'bottom-right',
  variant = 'handle',
  keepAspectRatio = false,
  shouldResize,
  onResizeStart,
  onResize,
  onResizeEnd,
  ...props
}: NodeResizeControlProps) {
  const runtime = useContext(NodeRuntimeContext)
  if (!runtime && !nodeId)
    throw new Error('NodeResizeControl must be rendered inside a custom node')
  const resizeNodeId = nodeId ?? runtime?.nodeId
  if (!resizeNodeId) throw new Error('NodeResizeControl requires a node id')
  return (
    <button
      ref={(element) => {
        if (!element) return
        ;(
          element as HTMLButtonElement & { __freeflowResize?: object }
        ).__freeflowResize = {
          position,
          keepAspectRatio,
          shouldResize,
          onResizeStart,
          onResize,
          onResizeEnd,
        }
      }}
      type="button"
      {...props}
      className={`freeflow__resize-control freeflow__resize-control-${variant} nodrag ${className ?? ''}`}
      aria-label={props['aria-label'] ?? 'Resize node'}
      data-control-id={controlId}
      data-node-resize=""
      data-node-id={resizeNodeId}
      data-min-width={minWidth}
      data-min-height={minHeight}
      data-max-width={maxWidth}
      data-max-height={maxHeight}
      style={{
        position: 'absolute',
        zIndex: 7,
        padding: 0,
        border: variant === 'handle' ? '2px solid white' : 0,
        background: '#6366f1',
        ...resizePositionStyle(position, variant),
        ...style,
      }}
    >
      {children}
    </button>
  )
}

export function NodeResizer({
  isVisible,
  handleClassName,
  handleStyle,
  lineClassName,
  lineStyle,
  ...props
}: Omit<
  NodeResizeControlProps,
  'children' | 'position' | 'variant' | 'className' | 'style'
> & {
  isVisible?: boolean
  handleClassName?: string
  handleStyle?: CSSProperties
  lineClassName?: string
  lineStyle?: CSSProperties
}) {
  const runtime = useContext(NodeRuntimeContext)
  if (!runtime)
    throw new Error('NodeResizer must be rendered inside a custom node')
  if (!(isVisible ?? runtime.selected)) return null
  const lines = ['top', 'right', 'bottom', 'left'] as const
  const handles = [
    'top-left',
    'top-right',
    'bottom-right',
    'bottom-left',
  ] as const
  return (
    <>
      {lines.map((position) => (
        <NodeResizeControl
          key={position}
          {...props}
          position={position}
          variant="line"
          className={lineClassName}
          style={lineStyle}
          aria-label={`Resize node from ${position}`}
        />
      ))}
      {handles.map((position) => (
        <NodeResizeControl
          key={position}
          {...props}
          position={position}
          variant="handle"
          className={handleClassName}
          style={handleStyle}
          aria-label={`Resize node from ${position}`}
        />
      ))}
    </>
  )
}

export { NodeToolbar, EdgeToolbar } from './toolbars'
