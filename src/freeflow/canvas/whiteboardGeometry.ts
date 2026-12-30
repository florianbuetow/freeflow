import type { FlowNode, Point, StrokePoint } from './model.ts'
import { getStroke } from 'perfect-freehand'
import { touches } from './edgeGeometry.ts'
function contains(point: Point, polygon: Point[]) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j]
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside
  }
  return inside
}
export function withinLasso(
  node: FlowNode,
  polygon: Point[],
  mode: 'full' | 'partial',
) {
  if (polygon.length < 3 || node.freeflow?.selectable === false) return false
  const right = node.x + node.width,
    bottom = node.y + node.height,
    corners = [
      { x: node.x, y: node.y },
      { x: right, y: node.y },
      { x: right, y: bottom },
      { x: node.x, y: bottom },
    ]
  const loop = [...polygon, polygon[0]],
    inRect = (p: Point) =>
      p.x > node.x && p.x < right && p.y > node.y && p.y < bottom
  const enclosed = corners.map(
    (p) => contains(p, polygon) || touches([p], loop, 0),
  )
  if (mode === 'partial')
    return (
      enclosed.some(Boolean) ||
      polygon.some(inRect) ||
      touches(loop, [...corners, corners[0]], 0)
    )
  if (!enclosed.every(Boolean) || polygon.some(inRect)) return false
  // A concave lasso can cross the interior between two exterior vertices.
  const inset = Math.min(0.0001, node.width / 4, node.height / 4)
  const inner = [
    { x: node.x + inset, y: node.y + inset },
    { x: right - inset, y: node.y + inset },
    { x: right - inset, y: bottom - inset },
    { x: node.x + inset, y: bottom - inset },
  ]
  return !touches(loop, [...inner, inner[0]], 0)
}
function outline(points: StrokePoint[]) {
  return getStroke(points, {
    size: 5,
    thinning: 0.65,
    smoothing: 0.5,
    streamline: 0.5,
    last: true,
    simulatePressure: !points.some((point) => point.pressure !== undefined),
  }).map(([x, y]) => ({ x, y }))
}

export function strokePath(points: StrokePoint[]): string {
  const polygon = outline(points)
  if (!polygon.length) return ''
  return 'M ' + polygon.map((p) => p.x + ' ' + p.y).join(' L ') + ' Z'
}

export function touchesDrawing(
  eraser: Point[],
  stroke: StrokePoint[],
  tolerance: number,
) {
  const polygon = outline(stroke)
  return (
    polygon.length > 0 &&
    (eraser.some((p) => contains(p, polygon)) ||
      touches(eraser, [...polygon, polygon[0]], tolerance))
  )
}
