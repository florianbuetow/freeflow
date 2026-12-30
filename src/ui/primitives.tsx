import { useEffect, useMemo, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Handle, Position, useNodeId } from '../freeflow/index'
import {
  BaseNode,
  BaseNodeContent,
  BaseNodeHeader,
  BaseNodeHeaderTitle,
} from './baseNode'
import {
  contrastTextColor,
  getLoopEdgePath,
  getSelfLoopEdgePath,
  PORT_TYPE_META,
  STICKY_NOTE_SWATCHES,
  type PortType,
} from './graphPrimitives'
import { PortalContainerContext, usePortalContainer } from './portalContext'
import './stickyNote.css'

export interface TypedHandleProps {
  id: string
  type: 'source' | 'target'
  position: Position
  portType: PortType
  label: string
  showLabel?: boolean
  compatible?: boolean
  incompatible?: boolean
  selected?: boolean
  onSelect?: (id: string, portType: PortType) => void
  style?: React.CSSProperties
}

export function TypedHandle({
  id,
  type,
  position,
  portType,
  label,
  showLabel = true,
  compatible = false,
  incompatible = false,
  selected = false,
  onSelect,
  style,
}: TypedHandleProps) {
  const nodeId = useNodeId()
  const meta = PORT_TYPE_META[portType]
  const ariaLabel = `${label} (${meta.label})`
  return (
    <div
      className="ff-typed-handle"
      data-port-type={portType}
      data-handle-side={type}
      data-compatible={compatible ? 'true' : undefined}
      data-incompatible={incompatible ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      style={style}
    >
      {nodeId ? (
        <Handle
          id={id}
          type={type}
          position={position}
          aria-label={ariaLabel}
          onClick={() => onSelect?.(id, portType)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onSelect?.(id, portType)
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="nodrag ff-connector ff-typed-handle__dot"
          aria-label={ariaLabel}
          aria-pressed={selected}
          onClick={() => onSelect?.(id, portType)}
        />
      )}
      {showLabel && <span className="ff-typed-handle__label">{label}</span>}
      <span className="ff-typed-handle__badge" aria-hidden="true">
        {meta.label}
      </span>
    </div>
  )
}

export type EdgeEndpointShape = 'arrow' | 'circle' | 'none'

export interface LoopEdgeProps {
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  arcOffset?: number
  endpoint?: EdgeEndpointShape
  label?: string
}

export function LoopEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  arcOffset = 84,
  endpoint = 'arrow',
  label,
}: LoopEdgeProps) {
  const d = getLoopEdgePath(sourceX, sourceY, targetX, targetY, arcOffset)
  const midX = (sourceX + targetX) / 2
  const midY = Math.max(sourceY, targetY) + arcOffset
  return (
    <g className="ff-loop-edge" data-endpoint={endpoint}>
      <path d={d} fill="none" strokeDasharray="6 5" />
      {endpoint === 'circle' && (
        <circle cx={targetX} cy={targetY} r={4} className="ff-loop-edge__cap" />
      )}
      {endpoint === 'arrow' && (
        <polygon
          points={`${targetX},${targetY} ${targetX - 8},${targetY - 4} ${targetX - 8},${targetY + 4}`}
          className="ff-loop-edge__cap"
        />
      )}
      {label && (
        <text
          x={midX}
          y={midY - 8}
          textAnchor="middle"
          className="ff-loop-edge__label"
        >
          {label}
        </text>
      )}
    </g>
  )
}

export interface SelfConnectingEdgeProps {
  x: number
  y: number
  radius?: number
  endpoint?: EdgeEndpointShape
  label?: string
}

export function SelfConnectingEdge({
  x,
  y,
  radius = 44,
  endpoint = 'arrow',
  label,
}: SelfConnectingEdgeProps) {
  const d = getSelfLoopEdgePath(x, y, radius)
  return (
    <g className="ff-self-edge" data-endpoint={endpoint}>
      <path d={d} fill="none" />
      {endpoint === 'circle' && (
        <circle cx={x} cy={y + 6} r={3.5} className="ff-self-edge__cap" />
      )}
      {endpoint === 'arrow' && (
        <polygon
          points={`${x},${y + 6} ${x + 8},${y + 2} ${x + 8},${y + 10}`}
          className="ff-self-edge__cap"
        />
      )}
      {label && (
        <text x={x + radius + 6} y={y + 4} className="ff-self-edge__label">
          {label}
        </text>
      )}
    </g>
  )
}

export interface CollapsibleNodePort {
  id: string
  label: string
  direction: 'input' | 'output'
  portType: PortType
}

export interface CollapsibleNodeProps {
  title: string
  collapsed: boolean
  onToggle: () => void
  ports: readonly CollapsibleNodePort[]
  children: ReactNode
}

export function CollapsibleNode({
  title,
  collapsed,
  onToggle,
  ports,
  children,
}: CollapsibleNodeProps) {
  const inputs = ports.filter((port) => port.direction === 'input')
  const outputs = ports.filter((port) => port.direction === 'output')

  return (
    <BaseNode
      className="ff-collapsible-node"
      data-collapsed={collapsed ? 'true' : 'false'}
    >
      <BaseNodeHeader>
        <BaseNodeHeaderTitle>{title}</BaseNodeHeaderTitle>
        <button
          type="button"
          className="nodrag ff-collapsible-node__toggle"
          aria-expanded={!collapsed}
          onClick={onToggle}
        >
          {collapsed ? 'Expand' : 'Minimize'}
        </button>
      </BaseNodeHeader>
      {collapsed ? (
        <div className="ff-collapsible-node__ports-rail">
          <div className="ff-collapsible-node__port-col">
            {inputs.map((port) => (
              <div key={port.id} style={{ position: 'relative' }}>
                <TypedHandle
                  id={port.id}
                  type="target"
                  position={Position.Left}
                  portType={port.portType}
                  label={port.label}
                  showLabel={false}
                />
              </div>
            ))}
          </div>
          <div className="ff-collapsible-node__port-col ff-collapsible-node__port-col--right">
            {outputs.map((port) => (
              <div key={port.id} style={{ position: 'relative' }}>
                <TypedHandle
                  id={port.id}
                  type="source"
                  position={Position.Right}
                  portType={port.portType}
                  label={port.label}
                  showLabel={false}
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <BaseNodeContent>{children}</BaseNodeContent>
      )}
    </BaseNode>
  )
}

export interface StickyNoteNodeProps {
  text: string
  color: string
  onChangeText: (next: string) => void
  onChangeColor: (next: string) => void
}

export function StickyNoteNode({
  text,
  color,
  onChangeText,
  onChangeColor,
}: StickyNoteNodeProps) {
  const foreground = contrastTextColor(color)
  return (
    <article
      className="ff-sticky-note"
      style={{ backgroundColor: color, color: foreground }}
    >
      <header className="ff-sticky-note__bar">
        <span>Note</span>
        <fieldset
          className="ff-sticky-note__swatches"
          aria-label="Note color"
          style={{ border: 0, margin: 0, padding: 0 }}
        >
          {STICKY_NOTE_SWATCHES.map((swatch) => (
            <button
              key={swatch.hex}
              type="button"
              className="nodrag ff-sticky-note__swatch"
              aria-label={`Set note color ${swatch.name}`}
              aria-pressed={color.toLowerCase() === swatch.hex}
              style={{ backgroundColor: swatch.hex }}
              onClick={() => onChangeColor(swatch.hex)}
            />
          ))}
        </fieldset>
      </header>
      <textarea
        className="nodrag ff-sticky-note__input"
        aria-label="Sticky note text"
        value={text}
        onChange={(event) => onChangeText(event.target.value)}
        rows={3}
      />
    </article>
  )
}

export interface DynamicPortItem {
  id: string
  label: string
  portType?: PortType
}

export interface DynamicPortListProps {
  items: readonly DynamicPortItem[]
  onAdd: () => void
  onRemove: (id: string) => void
  addLabel?: string
}

export function DynamicPortList({
  items,
  onAdd,
  onRemove,
  addLabel = 'Add port',
}: DynamicPortListProps) {
  return (
    <div className="ff-dynamic-ports">
      <ul className="ff-dynamic-ports__list">
        {items.map((item) => (
          <li key={item.id} className="ff-dynamic-ports__row">
            <span className="ff-dynamic-ports__name">{item.label}</span>
            <TypedHandle
              id={item.id}
              type="source"
              position={Position.Right}
              portType={item.portType ?? 'any'}
              label={item.label}
              showLabel={false}
            />
            <button
              type="button"
              className="nodrag ff-dynamic-ports__remove"
              aria-label={`Remove ${item.label}`}
              onClick={() => onRemove(item.id)}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="nodrag ff-dynamic-ports__add"
        onClick={onAdd}
      >
        + {addLabel}
      </button>
    </div>
  )
}

export function ScopedPortalProvider({
  className = 'ff-portal',
  theme = 'light',
  children,
}: {
  className?: string
  theme?: 'light' | 'dark'
  children: ReactNode
}) {
  const container = useMemo(() => {
    const el = document.createElement('div')
    el.className = className
    el.dataset.ffTheme = theme
    return el
  }, [className, theme])

  useEffect(() => {
    document.body.appendChild(container)
    return () => {
      container.remove()
    }
  }, [container])

  return (
    <PortalContainerContext.Provider value={container}>
      {children}
    </PortalContainerContext.Provider>
  )
}

export function ScopedPortal({ children }: { children: ReactNode }) {
  const container = usePortalContainer()
  if (!container) return null
  return createPortal(children, container)
}
