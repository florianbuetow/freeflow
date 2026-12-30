export interface CanvasViewport {
  x: number
  y: number
  zoom: number
}

export interface CanvasWheelEventLike {
  deltaX: number
  deltaY: number
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}

export interface CanvasWheelOptions {
  width: number
  height: number
  minZoom: number
  maxZoom: number
  zoomOnScroll: boolean
  zoomActive?: boolean
  panOnScroll: boolean
  panOnScrollMode?: 'free' | 'vertical' | 'horizontal'
  panOnScrollSpeed: number
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

/**
 * Single centralized wheel-to-viewport handler for every Freeflow canvas:
 * - Shift + wheel: horizontal scroll (pan X)
 * - Ctrl + wheel: vertical scroll (pan Y)
 * - Plain wheel (or Meta / zoom activation key): zoom anchored at the panel center
 * - Optional plain-wheel pan when zoomOnScroll is explicitly disabled and panOnScroll is enabled
 */
export function applyCanvasWheel(
  viewport: CanvasViewport,
  event: CanvasWheelEventLike,
  options: CanvasWheelOptions,
): CanvasViewport | null {
  const {
    width,
    height,
    minZoom,
    maxZoom,
    zoomOnScroll,
    zoomActive = false,
    panOnScroll,
    panOnScrollMode = 'free',
    panOnScrollSpeed,
  } = options

  if (event.shiftKey && !event.metaKey) {
    const delta =
      Math.abs(event.deltaX) >= Math.abs(event.deltaY)
        ? event.deltaX
        : event.deltaY
    return {
      ...viewport,
      x: viewport.x - delta * panOnScrollSpeed,
    }
  }

  if (event.ctrlKey && !event.metaKey) {
    const delta =
      Math.abs(event.deltaY) >= Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX
    return {
      ...viewport,
      y: viewport.y - delta * panOnScrollSpeed,
    }
  }

  if (zoomOnScroll || zoomActive || event.metaKey) {
    const cx = width / 2
    const cy = height / 2
    const zoom = clamp(
      viewport.zoom * Math.exp(-event.deltaY * 0.0025),
      minZoom,
      maxZoom,
    )
    const beforeX = (cx - viewport.x) / viewport.zoom
    const beforeY = (cy - viewport.y) / viewport.zoom
    return {
      x: cx - beforeX * zoom,
      y: cy - beforeY * zoom,
      zoom,
    }
  }

  if (!panOnScroll) return null

  return {
    ...viewport,
    x:
      viewport.x -
      (panOnScrollMode === 'vertical' ? 0 : event.deltaX * panOnScrollSpeed),
    y:
      viewport.y -
      (panOnScrollMode === 'horizontal' ? 0 : event.deltaY * panOnScrollSpeed),
  }
}

export function isWheelIgnoredTarget(
  target: EventTarget | null,
  noWheelClassName = 'nowheel',
): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(
    target.closest(
      `.${noWheelClassName},textarea,select,input,[data-wheel-scroll],.land-card-canvas`,
    ),
  )
}
