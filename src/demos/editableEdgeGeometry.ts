import type { CanvasEdgeGeometry } from '../freeflow/canvas/Canvas'
import type { Point } from '../freeflow/canvas/model'

export const editableRoutes = {
  linear: 'Linear',
  step: 'Step',
  catmull: 'Catmull-Rom',
  bezier: 'Bezier Catmull-Rom',
}
export type EditableRoute = keyof typeof editableRoutes

const direction = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
}
const xy = ({ x, y }: Point) => `${x} ${y}`
const translate = (point: Point, vector: Point, length: number): Point => ({
  x: point.x + vector.x * length,
  y: point.y + vector.y * length,
})

export function editableEdgeGeometry(
  geometry: CanvasEdgeGeometry,
  points: readonly Point[],
  mode: EditableRoute,
) {
  const start = { x: geometry.sourceX, y: geometry.sourceY }
  const end = { x: geometry.targetX, y: geometry.targetY }
  const vertices = [start, ...points, end]
  const segments = vertices.slice(1).map((b, index) => {
    const a = vertices[index]
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    if (mode === 'linear') return { path: `L ${xy(b)}`, middle }
    if (mode === 'step')
      return {
        path: `L ${middle.x} ${a.y} L ${middle.x} ${b.y} L ${xy(b)}`,
        middle,
      }

    const before = index === 0 ? a : vertices[index - 1]
    const after = index + 2 < vertices.length ? vertices[index + 2] : b
    const handleLength = Math.hypot(b.x - a.x, b.y - a.y) / 3
    const c1 =
      mode === 'bezier' && index === 0
        ? translate(a, direction[geometry.sourcePosition], handleLength)
        : translate(a, { x: b.x - before.x, y: b.y - before.y }, 1 / 6)
    const c2 =
      mode === 'bezier' && index === vertices.length - 2
        ? translate(b, direction[geometry.targetPosition], handleLength)
        : translate(b, { x: a.x - after.x, y: a.y - after.y }, 1 / 6)
    return {
      path: `C ${xy(c1)}, ${xy(c2)}, ${xy(b)}`,
      middle: {
        x: (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8,
        y: (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8,
      },
    }
  })
  return {
    path: `M ${xy(start)} ${segments.map((segment) => segment.path).join(' ')}`,
    insertionPoints: segments.map((segment) => segment.middle),
  }
}
