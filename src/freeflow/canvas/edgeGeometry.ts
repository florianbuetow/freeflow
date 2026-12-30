import type { FlowEdge, FlowNode, Point } from './model.ts'
import { routeEdge } from './routing.ts'
type Side = 'left' | 'right' | 'top' | 'bottom'
type Route =
  | { kind: 'polyline'; points: Point[] }
  | { kind: 'cubic'; points: [Point, Point, Point, Point] }
const unit: Record<Side, Point> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
}
const midpoint = (a: Point, b: Point) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
})
export function edgeRoute(
  edge: FlowEdge,
  source: FlowNode,
  target: FlowNode,
  nodes: FlowNode[],
  start: Point = {
    x: source.x + source.width,
    y: source.y + source.height / 2,
  },
  end: Point = { x: target.x, y: target.y + target.height / 2 },
  sourceSide: Side = 'right',
  targetSide: Side = 'left',
): Route {
  if (edge.points?.length || edge.type === 'straight')
    return { kind: 'polyline', points: [start, ...(edge.points ?? []), end] }
  if (edge.type === 'step')
    return {
      kind: 'polyline',
      points: routeEdge(
        source,
        target,
        nodes,
        start,
        end,
        sourceSide,
        targetSide,
      ),
    }
  const d = Math.max(40, Math.hypot(end.x - start.x, end.y - start.y) * 0.45)
  return {
    kind: 'cubic',
    points: [
      start,
      {
        x: start.x + unit[sourceSide].x * d,
        y: start.y + unit[sourceSide].y * d,
      },
      { x: end.x + unit[targetSide].x * d, y: end.y + unit[targetSide].y * d },
      end,
    ],
  }
}
export function routePath(route: Route) {
  const xy = (p: Point) => p.x + ' ' + p.y
  if (route.kind === 'polyline') return 'M ' + route.points.map(xy).join(' L ')
  const [a, b, c, d] = route.points
  return 'M ' + xy(a) + ' C ' + [b, c, d].map(xy).join(', ')
}
function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    t = Math.max(
      0,
      Math.min(
        1,
        ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1),
      ),
    )
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}
export function flattenRoute(route: Route, tolerance: number): Point[] {
  if (route.kind === 'polyline') return route.points
  const line: Point[] = [route.points[0]]
  function subdivide(a: Point, b: Point, c: Point, d: Point, depth: number) {
    if (
      depth === 16 ||
      Math.max(distanceToSegment(b, a, d), distanceToSegment(c, a, d)) <=
        tolerance
    ) {
      line.push(d)
      return
    }
    const ab = midpoint(a, b),
      bc = midpoint(b, c),
      cd = midpoint(c, d),
      m = midpoint(ab, bc),
      n = midpoint(bc, cd),
      h = midpoint(m, n)
    subdivide(a, ab, m, h, depth + 1)
    subdivide(h, n, cd, d, depth + 1)
  }
  subdivide(...route.points, 0)
  return line
}
function nearSegments(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  tolerance: number,
) {
  if (
    Math.max(a.x, b.x) + tolerance < Math.min(c.x, d.x) ||
    Math.max(c.x, d.x) + tolerance < Math.min(a.x, b.x) ||
    Math.max(a.y, b.y) + tolerance < Math.min(c.y, d.y) ||
    Math.max(c.y, d.y) + tolerance < Math.min(a.y, b.y)
  )
    return false
  const side = (a: Point, b: Point, p: Point) =>
    (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0)
    return true
  return (
    Math.min(
      distanceToSegment(a, c, d),
      distanceToSegment(b, c, d),
      distanceToSegment(c, a, b),
      distanceToSegment(d, a, b),
    ) <= tolerance
  )
}
export function touches(stroke: Point[], line: Point[], tolerance: number) {
  return stroke.some((b, i) =>
    line.some((d, j) =>
      nearSegments(
        stroke[Math.max(i - 1, 0)],
        b,
        line[Math.max(j - 1, 0)],
        d,
        tolerance,
      ),
    ),
  )
}
