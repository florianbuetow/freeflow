import {
  useId,
  useRef,
  type ComponentType,
  type PointerEvent,
  type SVGAttributes,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { EdgeLabel, EdgeText, type EdgeTextProps } from './EdgeText'
import { createPortal } from 'react-dom'
import { useNodes, useViewport, useFreeflowStoreApi } from './store'
import { useFreeflow, type FitViewOptions } from './instance'
import { useStore } from './store'
import { useFreeflowTheme } from './themes/themeContext'
import type { Node } from './types'
export { EdgeText, type EdgeTextProps }

export type PanelPosition = `${'top' | 'bottom'}-${'left' | 'center' | 'right'}`
export function Panel({
  position = 'top-left',
  children,
  style,
  className,
}: {
  position?: PanelPosition
  children: ReactNode
  style?: CSSProperties
  className?: string
}) {
  const [v, h] = position.split('-')
  return (
    <div
      className={['freeflow__panel', ...position.split('-'), className]
        .filter(Boolean)
        .join(' ')}
      style={{
        position: 'absolute',
        zIndex: 25,
        [v]: 12,
        ...(h === 'center'
          ? { left: '50%', transform: 'translateX(-50%)' }
          : { [h]: 12 }),
        ...style,
      }}
    >
      {children}
    </div>
  )
}
export function ControlButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} />
}
export interface ControlProps {
  position?: PanelPosition
  showZoom?: boolean
  showFitView?: boolean
  showInteractive?: boolean
  children?: ReactNode
  style?: CSSProperties
  className?: string
  'aria-label'?: string
  orientation?: 'horizontal' | 'vertical'
  fitViewOptions?: FitViewOptions
  onZoomIn?: () => void
  onZoomOut?: () => void
  onFitView?: () => void
  onInteractiveChange?: (interactive: boolean) => void
}
export function Controls({
  position = 'bottom-left',
  showZoom = true,
  showFitView = true,
  showInteractive = true,
  children,
  orientation = 'vertical',
  fitViewOptions,
  onZoomIn,
  onZoomOut,
  onFitView,
  onInteractiveChange,
  ...props
}: ControlProps) {
  const api = useFreeflow(),
    store = useFreeflowStoreApi(),
    locked = useStore((s) => !!s.locked),
    labels = useStore((s) => s.ariaLabelConfig),
    vp = useViewport(),
    minZoom = useStore((s) => s.minZoom ?? 0.5),
    maxZoom = useStore((s) => s.maxZoom ?? 2)
  return (
    <Panel position={position} className={props.className} style={props.style}>
      <fieldset
        aria-label={
          props['aria-label'] ??
          labels?.['controls.ariaLabel'] ??
          'Control Panel'
        }
        className="freeflow__controls"
        style={{
          margin: 0,
          padding: 0,
          flexDirection: orientation === 'horizontal' ? 'row' : 'column',
        }}
      >
        {showZoom && (
          <>
            <ControlButton
              aria-label={labels?.['controls.zoomIn.ariaLabel'] ?? 'Zoom in'}
              disabled={vp.zoom >= maxZoom}
              onClick={() => {
                void api.zoomIn()
                onZoomIn?.()
              }}
            >
              +
            </ControlButton>
            <ControlButton
              aria-label={labels?.['controls.zoomOut.ariaLabel'] ?? 'Zoom out'}
              disabled={vp.zoom <= minZoom}
              onClick={() => {
                void api.zoomOut()
                onZoomOut?.()
              }}
            >
              −
            </ControlButton>
          </>
        )}
        {showFitView && (
          <ControlButton
            aria-label={labels?.['controls.fitView.ariaLabel'] ?? 'Fit view'}
            onClick={() => {
              if (onFitView) onFitView()
              else void api.fitView(fitViewOptions)
            }}
          >
            ⛶
          </ControlButton>
        )}
        {showInteractive && (
          <ControlButton
            aria-label={
              labels?.['controls.interactive.ariaLabel'] ??
              'Toggle interactivity'
            }
            title={locked ? 'Unlock canvas' : 'Lock canvas'}
            aria-pressed={locked}
            onClick={() => {
              store.setState({ locked: !locked })
              onInteractiveChange?.(locked)
            }}
          >
            {locked ? '▣' : '▢'}
          </ControlButton>
        )}
        {children}
      </fieldset>
    </Panel>
  )
}
export function Background({
  variant,
  gap,
  size,
  offset = 0,
  lineWidth = 1,
  id: customId,
  style,
  className,
  patternClassName,
  color = 'var(--ff-grid-color)',
  bgColor = 'transparent',
}: {
  id?: string
  offset?: number | [number, number]
  lineWidth?: number
  style?: CSSProperties
  className?: string
  patternClassName?: string
  variant?: 'dots' | 'lines' | 'cross'
  gap?: number | [number, number]
  size?: number
  color?: string
  bgColor?: string
}) {
  const theme = useFreeflowTheme()
  const resolvedVariant = variant ?? theme?.background.variant ?? 'dots'
  const resolvedGap = gap ?? theme?.background.gap ?? 20
  const resolvedSize =
    size ?? theme?.background.size ?? (resolvedVariant === 'cross' ? 6 : 1)
  const vp = useViewport(),
    generated = useId(),
    id = customId ?? generated,
    [ox, oy] = Array.isArray(offset) ? offset : [offset, offset],
    [gx, gy] = Array.isArray(resolvedGap)
      ? resolvedGap
      : [resolvedGap, resolvedGap],
    w = gx * vp.zoom,
    h = gy * vp.zoom
  return (
    <svg
      aria-hidden="true"
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        background: bgColor,
        pointerEvents: 'none',
        zIndex: 0,
        ...style,
      }}
    >
      <defs>
        <pattern
          id={id}
          className={patternClassName}
          x={(vp.x + ox * vp.zoom) % w}
          y={(vp.y + oy * vp.zoom) % h}
          width={w}
          height={h}
          patternUnits="userSpaceOnUse"
        >
          {resolvedVariant === 'dots' ? (
            <circle
              cx={w / 2}
              cy={h / 2}
              r={resolvedSize * vp.zoom}
              fill={color}
            />
          ) : (
            <path
              d={
                resolvedVariant === 'lines'
                  ? `M0,${h} V0 H${w}`
                  : `M${w / 2 - resolvedSize / 2},${h / 2}h${resolvedSize} M${w / 2},${h / 2 - resolvedSize / 2}v${resolvedSize}`
              }
              fill="none"
              strokeWidth={lineWidth}
              stroke={color}
            />
          )}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}
export interface MiniMapNodeProps {
  id: string
  x: number
  y: number
  width: number
  height: number
  color?: string
  strokeColor?: string
  strokeWidth?: number
  borderRadius?: number
  selected?: boolean
  className?: string
  onClick?: (event: React.MouseEvent, id: string) => void
}
type NodeValue<T, N> = T | ((node: N) => T)
function resolveValue<T, N>(value: NodeValue<T, N>, node: N) {
  return typeof value === 'function' ? (value as (node: N) => T)(node) : value
}
export interface MiniMapProps<N extends Node = Node> {
  position?: PanelPosition
  pannable?: boolean
  zoomable?: boolean
  nodeColor?: NodeValue<string, N>
  nodeStrokeColor?: NodeValue<string, N>
  nodeClassName?: NodeValue<string, N>
  nodeStrokeWidth?: number
  nodeBorderRadius?: number
  nodeComponent?: ComponentType<MiniMapNodeProps>
  maskColor?: string
  maskStrokeColor?: string
  maskStrokeWidth?: number
  bgColor?: string
  offsetScale?: number
  style?: CSSProperties
  className?: string
  ariaLabel?: string
  zoomStep?: number
  inversePan?: boolean
  onNodeClick?: (event: React.MouseEvent, node: N) => void
  onClick?: (event: React.MouseEvent, point: { x: number; y: number }) => void
}
export function MiniMapNode({
  id,
  x,
  y,
  width,
  height,
  color,
  strokeColor,
  strokeWidth,
  borderRadius,
  className,
  onClick,
}: MiniMapNodeProps) {
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx={borderRadius}
      fill={color}
      stroke={strokeColor}
      strokeWidth={strokeWidth}
      className={className}
      onClick={(e) => onClick?.(e, id)}
    />
  )
}
export function MiniMap<N extends Node = Node>({
  position = 'bottom-right',
  pannable = false,
  zoomable = false,
  nodeColor = 'var(--ff-text-subtle)',
  nodeStrokeColor = 'none',
  nodeClassName = '',
  nodeStrokeWidth = 2,
  nodeBorderRadius,
  nodeComponent: Shape = MiniMapNode,
  maskColor,
  maskStrokeColor = 'none',
  maskStrokeWidth = 1,
  bgColor = 'var(--ff-surface)',
  offsetScale = 5,
  style,
  className,
  ariaLabel,
  zoomStep = 10,
  inversePan = false,
  onNodeClick,
  onClick,
}: MiniMapProps<N>) {
  const theme = useFreeflowTheme()
  const resolvedNodeBorderRadius =
    nodeBorderRadius ?? theme?.minimap.nodeBorderRadius ?? 4
  const resolvedMaskColor =
    maskColor ?? theme?.minimap.maskColor ?? 'rgba(180,184,190,.35)'
  const mapLabel = useStore((s) => s.ariaLabelConfig?.['minimap.ariaLabel'])
  const nodes = useNodes<N>().filter((n) => !n.hidden),
    store = useFreeflowStoreApi(),
    api = useFreeflow(),
    vp = useViewport()
  const view = {
    x: -vp.x / vp.zoom,
    y: -vp.y / vp.zoom,
    width: (store.root?.clientWidth ?? 0) / vp.zoom,
    height: (store.root?.clientHeight ?? 0) / vp.zoom,
  }
  const rects = nodes.map((n) => {
    const bounds = api.getInternalNode(n.id)
    return {
      id: n.id,
      x: bounds?.internals.positionAbsolute.x ?? n.position.x,
      y: bounds?.internals.positionAbsolute.y ?? n.position.y,
      width: n.measured?.width ?? n.width ?? 150,
      height: n.measured?.height ?? n.height ?? 48,
    }
  })
  const all = [...rects, view],
    left = Math.min(...all.map((n) => n.x)),
    top = Math.min(...all.map((n) => n.y)),
    right = Math.max(...all.map((n) => n.x + n.width)),
    bottom = Math.max(...all.map((n) => n.y + n.height)),
    margin =
      Math.max((right - left) / 150, (bottom - top) / 90, 1) * offsetScale
  const x = left - margin,
    y = top - margin,
    w = right - left + margin * 2,
    h = bottom - top + margin * 2
  const pointer = useRef<{
    x: number
    y: number
    cx: number
    cy: number
  } | null>(null)
  function mapPoint(e: React.MouseEvent<HTMLButtonElement>) {
    const matrix = e.currentTarget.querySelector('svg')?.getScreenCTM()
    if (!matrix)
      throw new Error('Minimap coordinate transformation is unavailable')
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
  }
  const pan = (e: PointerEvent<HTMLButtonElement>) => {
    if (!pointer.current) return
    const p = mapPoint(e),
      start = pointer.current,
      factor = inversePan ? -1 : 1
    void api.setCenter(
      start.cx + (p.x - start.x) * factor,
      start.cy + (p.y - start.y) * factor,
    )
  }
  const content = (
    <>
      {' '}
      {rects.map((rect, i) => (
        <Shape
          key={rect.id}
          {...rect}
          color={resolveValue(nodeColor, nodes[i])}
          strokeColor={resolveValue(nodeStrokeColor, nodes[i])}
          className={resolveValue(nodeClassName, nodes[i])}
          strokeWidth={nodeStrokeWidth}
          borderRadius={resolvedNodeBorderRadius}
          selected={nodes[i].selected}
          onClick={(e) => onNodeClick?.(e, nodes[i])}
        />
      ))}
      <path
        d={`M${x},${y}h${w}v${h}h-${w}Z M${view.x},${view.y}h${view.width}v${view.height}h-${view.width}Z`}
        fillRule="evenodd"
        fill={resolvedMaskColor}
        stroke={maskStrokeColor}
        strokeWidth={maskStrokeWidth}
        pointerEvents="none"
      />
    </>
  )
  if (!pannable && !zoomable && !onClick)
    return (
      <Panel position={position} className={className} style={style}>
        <svg
          className="freeflow__minimap"
          aria-label={ariaLabel ?? mapLabel ?? 'Minimap'}
          role="img"
          width={style?.width ?? 150}
          height={style?.height ?? 90}
          viewBox={`${x} ${y} ${w} ${h}`}
          style={{ background: bgColor }}
        >
          {content}
        </svg>
      </Panel>
    )
  return (
    <Panel position={position} className={className} style={style}>
      <button
        type="button"
        className="freeflow__minimap"
        aria-label={ariaLabel ?? mapLabel ?? 'Minimap'}
        onKeyDown={(e) => {
          const movement: Record<string, [number, number]> = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
          }
          if (pannable && movement[e.key]) {
            e.preventDefault()
            const [dx, dy] = movement[e.key]
            void api.setCenter(
              view.x + view.width / 2 + (dx * view.width) / 10,
              view.y + view.height / 2 + (dy * view.height) / 10,
            )
          } else if (zoomable && (e.key === '+' || e.key === '-')) {
            e.preventDefault()
            void api.zoomTo(
              vp.zoom * Math.pow(1 + zoomStep / 100, e.key === '+' ? 1 : -1),
            )
          }
        }}
        style={{
          display: 'block',
          padding: 0,
          background: bgColor,
          touchAction: 'none',
        }}
        onClick={(e) => {
          if (onClick)
            onClick(
              e,
              e.detail === 0
                ? { x: view.x + view.width / 2, y: view.y + view.height / 2 }
                : mapPoint(e),
            )
        }}
        onPointerDown={(e) => {
          if (!pannable) return
          const p = mapPoint(e)
          pointer.current = { x: p.x, y: p.y, cx: p.x, cy: p.y }
          e.currentTarget.setPointerCapture(e.pointerId)
          void api.setCenter(p.x, p.y)
        }}
        onPointerMove={pan}
        onPointerUp={() => {
          pointer.current = null
        }}
        onPointerCancel={() => {
          pointer.current = null
        }}
        onWheel={(e) => {
          if (zoomable) {
            e.stopPropagation()
            void api.zoomTo(
              vp.zoom * Math.pow(1 + zoomStep / 100, e.deltaY < 0 ? 1 : -1),
            )
          }
        }}
      >
        <svg
          style={{ display: 'block' }}
          width={style?.width ?? 150}
          height={style?.height ?? 90}
          viewBox={`${x} ${y} ${w} ${h}`}
        >
          {content}
        </svg>
      </button>
    </Panel>
  )
}
function ScenePortal({
  children,
  layer,
}: {
  children: ReactNode
  layer: string
}) {
  const root = useStore((s) => s.domNode)
  const element = root?.querySelector('.' + layer)
  return element ? createPortal(children, element) : null
}
export function ViewportPortal({ children }: { children: ReactNode }) {
  return <ScenePortal layer="freeflow__viewport-portal">{children}</ScenePortal>
}
export function EdgeLabelRenderer({ children }: { children: ReactNode }) {
  return (
    <ScenePortal layer="freeflow__edge-label-renderer">{children}</ScenePortal>
  )
}
export type BaseEdgeProps = Omit<
  SVGAttributes<SVGPathElement>,
  'd' | 'path' | 'markerStart' | 'markerEnd'
> &
  import('./types').EdgeLabelStyleOptions & {
    path: string
    markerStart?: string
    markerEnd?: string
    label?: ReactNode
    labelX?: number
    labelY?: number
    interactionWidth?: number
  }
export function BaseEdge({
  id,
  path,
  style,
  markerStart,
  markerEnd,
  label,
  labelX,
  labelY,
  interactionWidth = 20,
  labelStyle,
  labelShowBg,
  labelBgStyle,
  labelBgPadding,
  labelBgBorderRadius,
  ...props
}: BaseEdgeProps) {
  return (
    <>
      <path
        {...props}
        className={'freeflow__edge-path ' + (props.className ?? '')}
        id={id}
        d={path}
        fill="none"
        stroke="var(--ff-edge-stroke)"
        strokeWidth="var(--ff-edge-width)"
        style={style}
        markerStart={markerStart}
        markerEnd={markerEnd}
      />
      <path
        className="freeflow__edge-interaction"
        d={path}
        fill="none"
        stroke="transparent"
        strokeWidth={interactionWidth}
      />
      {label !== undefined && labelX !== undefined && labelY !== undefined && (
        <EdgeLabel
          x={labelX}
          y={labelY}
          label={label}
          options={{
            labelStyle,
            labelShowBg,
            labelBgStyle,
            labelBgPadding,
            labelBgBorderRadius,
          }}
        />
      )}
    </>
  )
}
