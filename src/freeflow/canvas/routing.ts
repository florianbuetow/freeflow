import type { FlowNode, Point } from './model.ts'
interface Box {
  left: number
  right: number
  top: number
  bottom: number
}
function intersects(a: Point, b: Point, box: Box) {
  return (
    Math.max(a.x, b.x) > box.left &&
    Math.min(a.x, b.x) < box.right &&
    Math.max(a.y, b.y) > box.top &&
    Math.min(a.y, b.y) < box.bottom
  )
}
function simplify(path: Point[]): Point[] {
  const result: Point[] = []
  for (const point of path) {
    const last = result.at(-1),
      before = result.at(-2)
    if (last && point.x === last.x && point.y === last.y) continue
    if (
      last &&
      before &&
      ((before.x === last.x && last.x === point.x) ||
        (before.y === last.y && last.y === point.y))
    )
      result.pop()
    result.push(point)
  }
  return result
}
type Side = 'left' | 'right' | 'top' | 'bottom'
function outward(point: Point, side: Side, gap: number) {
  return {
    x: point.x + (side === 'left' ? -gap : side === 'right' ? gap : 0),
    y: point.y + (side === 'top' ? -gap : side === 'bottom' ? gap : 0),
  }
}
/** Route between oriented ports on an orthogonal visibility grid. */
export function routeEdge(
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
): Point[] {
  const padding = 12
  const entry = outward(start, sourceSide, padding),
    exit = outward(end, targetSide, padding)
  const boxes = nodes
    .filter((n) => n.kind !== 'group' && n.kind !== 'drawing')
    .map((n) => ({
      left: n.x - padding,
      right: n.x + n.width + padding,
      top: n.y - padding,
      bottom: n.y + n.height + padding,
    }))
  const midpoint = (start.x + end.x) / 2
  const direct = [
    entry,
    { x: midpoint, y: entry.y },
    { x: midpoint, y: exit.y },
    exit,
  ]
  const clear = (a: Point, b: Point) =>
    !boxes.some((box) => intersects(a, b, box))
  if (
    sourceSide === 'right' &&
    targetSide === 'left' &&
    exit.x >= entry.x &&
    direct.slice(1).every((p, i) => clear(direct[i], p))
  )
    return simplify([start, ...direct, end])
  const xs = [
    ...new Set([entry.x, exit.x, ...boxes.flatMap((b) => [b.left, b.right])]),
  ].sort((a, b) => a - b)
  const ys = [
    ...new Set([entry.y, exit.y, ...boxes.flatMap((b) => [b.top, b.bottom])]),
  ].sort((a, b) => a - b)
  type Step = {
    ix: number
    iy: number
    axis: number
    cost: number
    estimate: number
    key: string
  }
  const id = (x: number, y: number, d: number) => x + ',' + y + ',' + d
  const ix = xs.indexOf(entry.x),
    iy = ys.indexOf(entry.y)
  const axis = sourceSide === 'left' || sourceSide === 'right' ? 1 : 2
  const initial = { ix, iy, axis, cost: 0, estimate: 0, key: id(ix, iy, axis) }
  const open: Step[] = [initial]
  const distance = new Map([[initial.key, 0]]),
    previous = new Map<string, Step>()
  while (open.length) {
    open.sort((a, b) => b.estimate - a.estimate)
    const current = open.pop()!
    if (distance.get(current.key) !== current.cost) continue
    const p = { x: xs[current.ix], y: ys[current.iy] }
    if (p.x === exit.x && p.y === exit.y) {
      const route: Point[] = []
      let cursor: Step | undefined = current
      while (cursor) {
        route.push({ x: xs[cursor.ix], y: ys[cursor.iy] })
        cursor = previous.get(cursor.key)
      }
      return simplify([start, ...route.reverse(), end])
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = current.ix + dx,
        ny = current.iy + dy
      if (nx < 0 || nx >= xs.length || ny < 0 || ny >= ys.length) continue
      const next = { x: xs[nx], y: ys[ny] },
        axis = dx ? 1 : 2
      if (!clear(p, next)) continue
      const cost =
        current.cost +
        Math.abs(next.x - p.x) +
        Math.abs(next.y - p.y) +
        (current.axis === axis ? 0 : 16)
      const key = id(nx, ny, axis)
      if (cost >= (distance.get(key) ?? Infinity)) continue
      distance.set(key, cost)
      previous.set(key, current)
      open.push({
        ix: nx,
        iy: ny,
        axis,
        cost,
        estimate: cost + Math.abs(next.x - exit.x) + Math.abs(next.y - exit.y),
        key,
      })
    }
  }
  // Overlapping endpoints can leave no unobstructed route out of a handle.
  return simplify([start, ...direct, end])
}
