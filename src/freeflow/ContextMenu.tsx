import { useEffect, useRef } from 'react'
import type { Edge, Node } from './types'

type MarkerObject = Exclude<Edge['markerEnd'], string | undefined>

export type ContextMenuTarget =
  | { type: 'node'; id: string; x: number; y: number }
  | { type: 'edge'; id: string; x: number; y: number }
  | { type: 'pane'; x: number; y: number }

const defaultArrowColor = '#465abe'

const nodeFillColors = [
  { label: 'White', value: '#ffffff' },
  { label: 'Slate', value: '#f1f5f9' },
  { label: 'Blue', value: '#dbeafe' },
  { label: 'Green', value: '#dcfce7' },
  { label: 'Amber', value: '#fef3c7' },
  { label: 'Rose', value: '#ffe4e6' },
  { label: 'Violet', value: '#ede9fe' },
] as const

const nodeBorderColors = [
  { label: 'Slate border', value: '#94a3b8' },
  { label: 'Blue border', value: '#3b82f6' },
  { label: 'Green border', value: '#22c55e' },
  { label: 'Amber border', value: '#f59e0b' },
  { label: 'Rose border', value: '#f43f5e' },
  { label: 'Violet border', value: '#8b5cf6' },
] as const

function resolveMarkerObject(
  marker: Edge['markerEnd'] | Edge['markerStart'],
): MarkerObject | null {
  if (!marker) return null
  if (typeof marker === 'string') {
    return {
      type: marker === 'arrow' ? 'arrow' : 'arrowclosed',
      color: defaultArrowColor,
      width: 10,
      height: 10,
    }
  }
  return marker
}

function defaultMarker(
  type: 'arrow' | 'arrowclosed' = 'arrowclosed',
): MarkerObject {
  return {
    type,
    color: defaultArrowColor,
    width: 10,
    height: 10,
  }
}

export function ContextMenu<N extends Node, E extends Edge>({
  target,
  node,
  edge,
  onClose,
  onEditNodeLabel,
  onUpdateNode,
  onDuplicateNode,
  onDeleteNode,
  onUpdateEdge,
  onDeleteEdge,
  onAutoArrange,
  onFitView,
}: {
  target: ContextMenuTarget
  node?: N
  edge?: E
  onClose: () => void
  onEditNodeLabel: (node: N) => void
  onUpdateNode: (node: N) => void
  onDuplicateNode: (node: N) => void
  onDeleteNode: (node: N) => void
  onUpdateEdge: (edge: E) => void
  onDeleteEdge: (edge: E) => void
  onAutoArrange: () => void
  onFitView: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof globalThis.Node &&
        ref.current?.contains(event.target)
      )
        return
      onClose()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  const maxLeft =
    typeof window !== 'undefined'
      ? Math.max(8, window.innerWidth - 236)
      : target.x
  const maxTop =
    typeof window !== 'undefined'
      ? Math.max(8, window.innerHeight - 360)
      : target.y
  const left = Math.min(Math.max(8, target.x), maxLeft)
  const top = Math.min(Math.max(8, target.y), maxTop)

  const activeTip = edge
    ? (resolveMarkerObject(edge.markerEnd) ??
      resolveMarkerObject(edge.markerStart) ??
      defaultMarker())
    : defaultMarker()

  const applyLineStyle = (strokeDasharray: string) => {
    if (!edge) return
    onUpdateEdge({
      ...edge,
      style: { ...edge.style, strokeDasharray },
    })
    onClose()
  }

  const applyDirection = (
    direction: 'forward' | 'backward' | 'both' | 'none',
  ) => {
    if (!edge) return
    const marker = activeTip
    onUpdateEdge({
      ...edge,
      markerStart:
        direction === 'backward' || direction === 'both' ? marker : undefined,
      markerEnd:
        direction === 'forward' || direction === 'both' ? marker : undefined,
    })
    onClose()
  }

  const applyArrowTip = (tip: 'arrowclosed' | 'arrow' | 'none') => {
    if (!edge) return
    if (tip === 'none') {
      onUpdateEdge({
        ...edge,
        markerStart: undefined,
        markerEnd: undefined,
      })
      onClose()
      return
    }
    const nextMarker: MarkerObject = { ...activeTip, type: tip }
    const hasStart = Boolean(edge.markerStart)
    const hasEnd = Boolean(edge.markerEnd)
    onUpdateEdge({
      ...edge,
      markerStart: hasStart ? nextMarker : undefined,
      markerEnd: hasEnd || !hasStart ? nextMarker : undefined,
    })
    onClose()
  }

  return (
    <div
      ref={ref}
      className="flow-context-menu"
      role="menu"
      aria-label={`${target.type} actions`}
      style={{ left, top }}
    >
      {target.type === 'node' && node && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onEditNodeLabel(node)
              onClose()
            }}
          >
            Edit label
          </button>
          <hr className="flow-context-menu__divider" />
          <div className="flow-context-menu__label">Fill color</div>
          <div className="flow-context-menu__swatches">
            {nodeFillColors.map((swatch) => (
              <button
                key={swatch.value}
                type="button"
                role="menuitem"
                className="flow-context-menu__swatch"
                style={{ backgroundColor: swatch.value }}
                aria-label={`Fill ${swatch.label}`}
                title={swatch.label}
                onClick={() => {
                  onUpdateNode({
                    ...node,
                    style: { ...node.style, backgroundColor: swatch.value },
                  })
                  onClose()
                }}
              />
            ))}
          </div>
          <hr className="flow-context-menu__divider" />
          <div className="flow-context-menu__label">Border</div>
          <div className="flow-context-menu__swatches">
            {nodeBorderColors.map((swatch) => (
              <button
                key={swatch.value}
                type="button"
                role="menuitem"
                className="flow-context-menu__swatch flow-context-menu__swatch--border"
                style={{ borderColor: swatch.value }}
                aria-label={swatch.label}
                title={swatch.label}
                onClick={() => {
                  onUpdateNode({
                    ...node,
                    style: {
                      ...node.style,
                      borderColor: swatch.value,
                      borderWidth: node.style?.borderWidth ?? 2,
                      borderStyle: node.style?.borderStyle ?? 'solid',
                    },
                  })
                  onClose()
                }}
              />
            ))}
          </div>
          <div className="flow-context-menu__row">
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Solid border"
              title="Solid border"
              onClick={() => {
                onUpdateNode({
                  ...node,
                  style: {
                    ...node.style,
                    borderStyle: 'solid',
                    borderWidth: 2,
                  },
                })
                onClose()
              }}
            >
              <svg
                viewBox="0 0 36 12"
                width="36"
                height="12"
                aria-hidden="true"
              >
                <line
                  x1="2"
                  y1="6"
                  x2="34"
                  y2="6"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Dashed border"
              title="Dashed border"
              onClick={() => {
                onUpdateNode({
                  ...node,
                  style: {
                    ...node.style,
                    borderStyle: 'dashed',
                    borderWidth: 2,
                  },
                })
                onClose()
              }}
            >
              <svg
                viewBox="0 0 36 12"
                width="36"
                height="12"
                aria-hidden="true"
              >
                <line
                  x1="2"
                  y1="6"
                  x2="34"
                  y2="6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              </svg>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Dotted border"
              title="Dotted border"
              onClick={() => {
                onUpdateNode({
                  ...node,
                  style: {
                    ...node.style,
                    borderStyle: 'dotted',
                    borderWidth: 2,
                  },
                })
                onClose()
              }}
            >
              <svg
                viewBox="0 0 36 12"
                width="36"
                height="12"
                aria-hidden="true"
              >
                <line
                  x1="2"
                  y1="6"
                  x2="34"
                  y2="6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="2 3"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          <hr className="flow-context-menu__divider" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onDuplicateNode(node)
              onClose()
            }}
          >
            Duplicate
          </button>
          {node.deletable !== false && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onDeleteNode(node)
                onClose()
              }}
            >
              Delete
            </button>
          )}
        </>
      )}

      {target.type === 'edge' && edge && (
        <>
          <div className="flow-context-menu__label">Line style</div>
          <div className="flow-context-menu__row">
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Solid line"
              title="Solid line"
              onClick={() => applyLineStyle('none')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="2"
                  y1="7"
                  x2="34"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Dashed line"
              title="Dashed line"
              onClick={() => applyLineStyle('8 5')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="2"
                  y1="7"
                  x2="34"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              </svg>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Dotted line"
              title="Dotted line"
              onClick={() => applyLineStyle('2 4')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="2"
                  y1="7"
                  x2="34"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="2 3"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          <hr className="flow-context-menu__divider" />
          <div className="flow-context-menu__label">Arrow direction</div>
          <div className="flow-context-menu__row">
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Backward (←)"
              title="Left / Backward"
              onClick={() => applyDirection('backward')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="8"
                  y1="7"
                  x2="33"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path d="M10 3L3 7L10 11Z" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Both ways (↔)"
              title="Both ways"
              onClick={() => applyDirection('both')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="8"
                  y1="7"
                  x2="28"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path d="M10 3L3 7L10 11Z" fill="currentColor" />
                <path d="M26 3L33 7L26 11Z" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Forward (→)"
              title="Right / Forward"
              onClick={() => applyDirection('forward')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="3"
                  y1="7"
                  x2="28"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path d="M26 3L33 7L26 11Z" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="No arrows"
              title="No arrows"
              onClick={() => applyDirection('none')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="3"
                  y1="7"
                  x2="33"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
            </button>
          </div>
          <hr className="flow-context-menu__divider" />
          <div className="flow-context-menu__label">Arrow tip</div>
          <div className="flow-context-menu__row">
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Filled arrow"
              title="Filled arrow"
              onClick={() => applyArrowTip('arrowclosed')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="3"
                  y1="7"
                  x2="26"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path d="M24 2.5L33 7L24 11.5Z" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="Open arrow"
              title="Open arrow"
              onClick={() => applyArrowTip('arrow')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="3"
                  y1="7"
                  x2="31"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path
                  d="M24 2.5L32 7L24 11.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              role="menuitem"
              className="flow-context-menu__icon"
              aria-label="No arrow tip"
              title="No arrow tip"
              onClick={() => applyArrowTip('none')}
            >
              <svg
                viewBox="0 0 36 14"
                width="36"
                height="14"
                aria-hidden="true"
              >
                <line
                  x1="3"
                  y1="7"
                  x2="33"
                  y2="7"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <line
                  x1="14"
                  y1="11"
                  x2="22"
                  y2="3"
                  stroke="currentColor"
                  strokeWidth="1.75"
                />
              </svg>
            </button>
          </div>
          {edge.deletable !== false && (
            <>
              <hr className="flow-context-menu__divider" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onDeleteEdge(edge)
                  onClose()
                }}
              >
                Delete
              </button>
            </>
          )}
        </>
      )}

      {target.type === 'pane' && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onAutoArrange()
              onClose()
            }}
          >
            Auto arrange
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onFitView()
              onClose()
            }}
          >
            Fit view
          </button>
        </>
      )}
    </div>
  )
}
