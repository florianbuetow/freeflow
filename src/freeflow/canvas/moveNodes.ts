import type { FlowNode, Point } from './model'
type Extent = [[number, number], [number, number]]
interface Motion {
  origins: Map<string, Point>
  anchorId: string
  delta: Point
  zoom: number
  snap: boolean
  snapGrid: [number, number]
  guides: boolean
  extent?: Extent
  extentFor?: (id: string) => Extent | undefined
}
function closestGuide(
  start: number,
  size: number,
  others: [number, number][],
  limit: number,
) {
  let best: { shift: number; line: number } | undefined
  for (const [x, width] of others)
    for (const to of [x, x + width / 2, x + width])
      for (const from of [start, start + size / 2, start + size]) {
        const shift = to - from
        if (
          Math.abs(shift) < limit &&
          (!best || Math.abs(shift) < Math.abs(best.shift))
        )
          best = { shift, line: to }
      }
  return best
}
export function moveNodes(nodes: FlowNode[], motion: Motion) {
  const { origins, delta, zoom, snap, snapGrid } = motion,
    anchor = nodes.find((n) => n.id === motion.anchorId)
  if (!anchor) throw new Error('Drag anchor no longer exists')
  const start = origins.get(anchor.id)!
  let dx = delta.x,
    dy = delta.y
  const other = motion.guides
    ? nodes.filter((n) => !origins.has(n.id) && n.kind !== 'group')
    : []
  const gx = closestGuide(
    start.x + dx,
    anchor.width,
    other.map((n) => [n.x, n.width]),
    6 / zoom,
  )
  const gy = closestGuide(
    start.y + dy,
    anchor.height,
    other.map((n) => [n.y, n.height]),
    6 / zoom,
  )
  if (gx) dx += gx.shift
  else if (snap)
    dx = Math.round((start.x + dx) / snapGrid[0]) * snapGrid[0] - start.x
  if (gy) dy += gy.shift
  else if (snap)
    dy = Math.round((start.y + dy) / snapGrid[1]) * snapGrid[1] - start.y
  let left = -Infinity,
    right = Infinity,
    top = -Infinity,
    bottom = Infinity
  for (const n of nodes) {
    const origin = origins.get(n.id)
    if (!origin) continue
    const extent =
      n.parentId && origins.has(n.parentId)
        ? motion.extent
        : (motion.extentFor?.(n.id) ?? motion.extent)
    if (!extent) continue
    left = Math.max(left, extent[0][0] - origin.x)
    right = Math.min(right, extent[1][0] - origin.x - n.width)
    top = Math.max(top, extent[0][1] - origin.y)
    bottom = Math.min(bottom, extent[1][1] - origin.y - n.height)
  }
  dx = Math.max(left, Math.min(right, dx))
  dy = Math.max(top, Math.min(bottom, dy))
  return {
    nodes: nodes.map((n) => {
      const origin = origins.get(n.id)
      return origin ? { ...n, x: origin.x + dx, y: origin.y + dy } : n
    }),
    guides: { x: gx?.line, y: gy?.line },
  }
}

export function expandParents(
  nodes: FlowNode[],
  movedIds: ReadonlySet<string>,
  shouldExpandParent?: (id: string) => boolean,
): FlowNode[] {
  if (!shouldExpandParent || movedIds.size === 0) return nodes
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const queue = [...movedIds]
  const queued = new Set(queue)
  let changed = false
  let steps = 0
  const limit = nodes.length * 4 + queue.length
  while (queue.length > 0 && steps < limit) {
    steps += 1
    const childId = queue.shift()!
    queued.delete(childId)
    const child = byId.get(childId)
    if (!child?.parentId) continue
    if (movedIds.has(child.parentId)) continue
    if (!shouldExpandParent(child.id)) continue
    const parent = byId.get(child.parentId)
    if (!parent) continue
    const left = Math.min(parent.x, child.x)
    const top = Math.min(parent.y, child.y)
    const right = Math.max(parent.x + parent.width, child.x + child.width)
    const bottom = Math.max(parent.y + parent.height, child.y + child.height)
    const width = right - left
    const height = bottom - top
    if (
      left !== parent.x ||
      top !== parent.y ||
      width !== parent.width ||
      height !== parent.height
    ) {
      byId.set(parent.id, { ...parent, x: left, y: top, width, height })
      changed = true
      if (!queued.has(parent.id)) {
        queued.add(parent.id)
        queue.push(parent.id)
      }
    }
  }
  return changed ? nodes.map((n) => byId.get(n.id)!) : nodes
}
