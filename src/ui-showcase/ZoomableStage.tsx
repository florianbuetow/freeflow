import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import {
  applyCanvasWheel,
  isWheelIgnoredTarget,
  type CanvasViewport,
} from '../freeflow/canvas/canvasWheel'
import { CanvasControls } from '../freeflow/CanvasControls'
import '../freeflow/tokens.css'
import '../freeflow/canvas/Canvas.css'

const INTERACTIVE_SELECTOR =
  'button:not(.flow-canvas__surface),input,textarea,select,a,summary,label,[contenteditable=true],.advanced-node,.rotatable-node,.source-chip,.collector,.ghost,.advanced-edge,.drag-handle-demo article'

export function ZoomableStage({
  children,
  className,
  label = 'Interactive demo canvas',
  minZoom = 0.2,
  maxZoom = 2.5,
}: {
  children: ReactNode
  className?: string
  label?: string
  minZoom?: number
  maxZoom?: number
}) {
  const containerRef = useRef<HTMLElement>(null)
  const [viewport, setViewport] = useState<CanvasViewport>({
    x: 0,
    y: 0,
    zoom: 1,
  })
  const panRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)
  const [panning, setPanning] = useState(false)
  const [locked, setLocked] = useState(false)

  const handleWheel = (event: ReactWheelEvent<HTMLElement>) => {
    if (isWheelIgnoredTarget(event.target)) return
    const el = containerRef.current
    if (!el) return
    event.preventDefault()
    const next = applyCanvasWheel(viewport, event, {
      width: el.clientWidth,
      height: el.clientHeight,
      minZoom,
      maxZoom,
      zoomOnScroll: true,
      panOnScroll: false,
      panOnScrollSpeed: 1,
    })
    if (next) setViewport(next)
  }

  const startPan = (event: ReactPointerEvent<HTMLElement>) => {
    if (locked || event.button !== 0) return
    if (
      event.target instanceof Element &&
      event.target.closest(INTERACTIVE_SELECTOR)
    ) {
      return
    }
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: viewport.x,
      originY: viewport.y,
    }
    setPanning(true)
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const movePan = (event: ReactPointerEvent<HTMLElement>) => {
    const pan = panRef.current
    if (!pan || pan.pointerId !== event.pointerId) return
    setViewport((current) => ({
      ...current,
      x: pan.originX + (event.clientX - pan.startX),
      y: pan.originY + (event.clientY - pan.startY),
    }))
  }

  const endPan = (event: ReactPointerEvent<HTMLElement>) => {
    if (panRef.current?.pointerId !== event.pointerId) return
    panRef.current = null
    setPanning(false)
  }

  const zoomBy = (factor: number) => {
    const el = containerRef.current
    if (!el) return
    const cx = el.clientWidth / 2
    const cy = el.clientHeight / 2
    setViewport((current) => {
      const nextZoom = Math.min(
        maxZoom,
        Math.max(minZoom, current.zoom * factor),
      )
      const beforeX = (cx - current.x) / current.zoom
      const beforeY = (cy - current.y) / current.zoom
      return {
        x: cx - beforeX * nextZoom,
        y: cy - beforeY * nextZoom,
        zoom: nextZoom,
      }
    })
  }

  const resetView = () => setViewport({ x: 0, y: 0, zoom: 1 })

  return (
    <section
      ref={containerRef}
      aria-label={label}
      className={`flow-canvas flow-canvas--select flow-canvas--pannable${panning ? ' flow-canvas--panning' : ''}${className ? ` ${className}` : ''}`}
      onWheel={handleWheel}
      onPointerDown={startPan}
      onPointerMove={movePan}
      onPointerUp={endPan}
      onPointerCancel={endPan}
    >
      <div
        className="flow-canvas__grid"
        style={{
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
          backgroundSize: `${20 * viewport.zoom}px ${20 * viewport.zoom}px`,
        }}
      />
      <button
        type="button"
        className="flow-canvas__surface"
        aria-label="Canvas interaction surface"
        tabIndex={-1}
      />
      <div
        className="flow-canvas__stage"
        style={{
          position: 'absolute',
          zIndex: 2,
          inset: 0,
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
          transformOrigin: '0 0',
          pointerEvents: locked ? 'none' : undefined,
        }}
      >
        {children}
      </div>
      <CanvasControls
        zoom={viewport.zoom}
        minZoom={minZoom}
        maxZoom={maxZoom}
        locked={locked}
        onZoom={zoomBy}
        onFit={resetView}
        onToggle={() => setLocked((current) => !current)}
      />
    </section>
  )
}
