export function CanvasControls({
  zoom,
  minZoom,
  maxZoom,
  locked,
  onZoom,
  onFit,
  onToggle,
}: {
  zoom: number
  minZoom: number
  maxZoom: number
  locked: boolean
  onZoom: (factor: number) => void
  onFit: () => void
  onToggle: () => void
}) {
  return (
    <div className="flow-controls" role="toolbar" aria-label="Canvas controls">
      <button
        type="button"
        aria-label="Zoom in"
        disabled={zoom >= maxZoom}
        onClick={() => onZoom(1.2)}
      >
        +
      </button>
      <button
        type="button"
        aria-label="Zoom out"
        disabled={zoom <= minZoom}
        onClick={() => onZoom(1 / 1.2)}
      >
        −
      </button>
      <button type="button" aria-label="Fit view" onClick={onFit}>
        ⛶
      </button>
      <button
        type="button"
        aria-label="Toggle interactivity"
        title={locked ? 'Unlock canvas' : 'Lock canvas'}
        aria-pressed={locked}
        onClick={onToggle}
      >
        {locked ? '▣' : '▢'}
      </button>
      <output className="flow-zoom" aria-label="Zoom level">
        {Math.round(zoom * 100)}%
      </output>
    </div>
  )
}
