import type { Point, Position } from './types'

export type PathParams = {
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  sourcePosition?: Position
  targetPosition?: Position
}

type PathResult = [
  path: string,
  labelX: number,
  labelY: number,
  offsetX: number,
  offsetY: number,
]

const DEFAULT_STUB_MARGIN = 24
const DEFAULT_CORNER_RADIUS = 6
const MIN_REVERSE_TANGENT = 32

function portNormal(side: Position): Point {
  if (side === 'left') return { x: -1, y: 0 }
  if (side === 'right') return { x: 1, y: 0 }
  if (side === 'top') return { x: 0, y: -1 }
  return { x: 0, y: 1 }
}

function stepOut(origin: Point, side: Position, distance: number): Point {
  const dir = portNormal(side)
  return { x: origin.x + dir.x * distance, y: origin.y + dir.y * distance }
}

function packResult(
  svgPath: string,
  labelX: number,
  labelY: number,
  params: PathParams,
): PathResult {
  return [
    svgPath,
    labelX,
    labelY,
    Math.abs(labelX - params.sourceX),
    Math.abs(labelY - params.sourceY),
  ]
}

export function getEdgeCenter(p: PathParams): [number, number, number, number] {
  const midX = (p.sourceX + p.targetX) / 2
  const midY = (p.sourceY + p.targetY) / 2
  return [midX, midY, Math.abs(midX - p.sourceX), Math.abs(midY - p.sourceY)]
}

export function getBezierEdgeCenter(
  p: Omit<PathParams, 'sourcePosition' | 'targetPosition'> & {
    sourceControlX: number
    sourceControlY: number
    targetControlX: number
    targetControlY: number
  },
): [number, number, number, number] {
  // Cubic Bernstein evaluation at t = 0.5: (P0 + 3*P1 + 3*P2 + P3) / 8
  const midX =
    (p.sourceX + 3 * p.sourceControlX + 3 * p.targetControlX + p.targetX) / 8
  const midY =
    (p.sourceY + 3 * p.sourceControlY + 3 * p.targetControlY + p.targetY) / 8
  return [midX, midY, Math.abs(midX - p.sourceX), Math.abs(midY - p.sourceY)]
}

export function getStraightPath(p: PathParams): PathResult {
  const midX = (p.sourceX + p.targetX) / 2
  const midY = (p.sourceY + p.targetY) / 2
  return packResult(
    `M ${p.sourceX} ${p.sourceY} L ${p.targetX} ${p.targetY}`,
    midX,
    midY,
    p,
  )
}

function buildCubicPath(
  p: PathParams,
  tension: number,
  linearHandles: boolean,
): PathResult {
  const startDir = portNormal(p.sourcePosition ?? 'bottom')
  const endDir = portNormal(p.targetPosition ?? 'top')
  const dx = p.targetX - p.sourceX
  const dy = p.targetY - p.sourceY
  const span = Math.hypot(dx, dy)

  const handleLength = (projection: number): number => {
    if (linearHandles) return projection * 0.5
    return projection >= 0
      ? projection * 0.5
      : Math.max(MIN_REVERSE_TANGENT, span * tension)
  }

  const startLen = handleLength(dx * startDir.x + dy * startDir.y)
  const endLen = handleLength(-(dx * endDir.x + dy * endDir.y))

  const c1x = p.sourceX + startDir.x * startLen
  const c1y = p.sourceY + startDir.y * startLen
  const c2x = p.targetX + endDir.x * endLen
  const c2y = p.targetY + endDir.y * endLen

  const [midX, midY] = getBezierEdgeCenter({
    ...p,
    sourceControlX: c1x,
    sourceControlY: c1y,
    targetControlX: c2x,
    targetControlY: c2y,
  })
  return packResult(
    `M ${p.sourceX} ${p.sourceY} C ${c1x} ${c1y} ${c2x} ${c2y} ${p.targetX} ${p.targetY}`,
    midX,
    midY,
    p,
  )
}

export function getBezierPath(
  p: PathParams & { curvature?: number },
): PathResult {
  return buildCubicPath(p, p.curvature ?? 0.25, false)
}

export function getSimpleBezierPath(p: PathParams): PathResult {
  return buildCubicPath(p, 0.25, true)
}

function buildOrthogonalWaypoints(
  start: Point,
  end: Point,
  startSide: Position,
  endSide: Position,
  margin: number,
  split: number,
  centerX?: number,
  centerY?: number,
): Point[] {
  const startStub = stepOut(start, startSide, margin)
  const endStub = stepOut(end, endSide, margin)
  const startHorizontal = startSide === 'left' || startSide === 'right'
  const endHorizontal = endSide === 'left' || endSide === 'right'

  if (startHorizontal && endHorizontal) {
    if (startSide === endSide) {
      const outerX =
        startSide === 'right'
          ? Math.max(startStub.x, endStub.x)
          : Math.min(startStub.x, endStub.x)
      return [start, { x: outerX, y: start.y }, { x: outerX, y: end.y }, end]
    }
    const forward =
      (startSide === 'right' && startStub.x <= endStub.x) ||
      (startSide === 'left' && startStub.x >= endStub.x)
    if (forward) {
      const bridgeX = centerX ?? startStub.x + (endStub.x - startStub.x) * split
      return [start, { x: bridgeX, y: start.y }, { x: bridgeX, y: end.y }, end]
    }
    const channelY = centerY ?? (start.y + end.y) / 2
    return [
      start,
      startStub,
      { x: startStub.x, y: channelY },
      { x: endStub.x, y: channelY },
      endStub,
      end,
    ]
  }

  if (!startHorizontal && !endHorizontal) {
    if (startSide === endSide) {
      const outerY =
        startSide === 'bottom'
          ? Math.max(startStub.y, endStub.y)
          : Math.min(startStub.y, endStub.y)
      return [start, { x: start.x, y: outerY }, { x: end.x, y: outerY }, end]
    }
    const forward =
      (startSide === 'bottom' && startStub.y <= endStub.y) ||
      (startSide === 'top' && startStub.y >= endStub.y)
    if (forward) {
      const bridgeY = centerY ?? startStub.y + (endStub.y - startStub.y) * split
      return [start, { x: start.x, y: bridgeY }, { x: end.x, y: bridgeY }, end]
    }
    const channelX = centerX ?? (start.x + end.x) / 2
    return [
      start,
      startStub,
      { x: channelX, y: startStub.y },
      { x: channelX, y: endStub.y },
      endStub,
      end,
    ]
  }

  // Perpendicular handles: prefer a single clean elbow when it clears both stubs.
  const startDir = portNormal(startSide)
  const endDir = portNormal(endSide)
  const directElbow = startHorizontal
    ? { x: end.x, y: start.y }
    : { x: start.x, y: end.y }
  const clearsStart =
    (directElbow.x - start.x) * startDir.x +
      (directElbow.y - start.y) * startDir.y >=
    margin
  const clearsEnd =
    (directElbow.x - end.x) * endDir.x + (directElbow.y - end.y) * endDir.y >=
    margin
  if (clearsStart && clearsEnd) {
    return [start, directElbow, end]
  }
  const detourCorner = startHorizontal
    ? { x: startStub.x, y: endStub.y }
    : { x: endStub.x, y: startStub.y }
  return [start, startStub, detourCorner, endStub, end]
}

function compactOrthogonalVertices(rawPoints: readonly Point[]): Point[] {
  const deduped = rawPoints.filter((pt, idx) => {
    if (idx === 0) return true
    const prior = rawPoints[idx - 1]
    return prior.x !== pt.x || prior.y !== pt.y
  })
  if (deduped.length <= 2) return deduped

  const vertices: Point[] = [deduped[0]]
  for (let i = 1; i < deduped.length - 1; i += 1) {
    const enter = vertices[vertices.length - 1]
    const corner = deduped[i]
    const exit = deduped[i + 1]
    const enterStepX = Math.sign(corner.x - enter.x)
    const enterStepY = Math.sign(corner.y - enter.y)
    const exitStepX = Math.sign(exit.x - corner.x)
    const exitStepY = Math.sign(exit.y - corner.y)
    if (enterStepX !== exitStepX || enterStepY !== exitStepY) {
      vertices.push(corner)
    }
  }
  vertices.push(deduped[deduped.length - 1])
  return vertices
}

function polylineToRoundedSvg(
  points: readonly Point[],
  cornerRadius: number,
): string {
  const first = points[0]
  if (!first) return ''
  const commands: string[] = [`M ${first.x} ${first.y}`]
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1]
    const curr = points[i]
    const next = points[i + 1]
    const lenIn = Math.hypot(curr.x - prev.x, curr.y - prev.y)
    const lenOut = Math.hypot(next.x - curr.x, next.y - curr.y)
    const trim = Math.min(cornerRadius, lenIn / 2, lenOut / 2)
    if (trim <= 0 || lenIn === 0 || lenOut === 0) {
      commands.push(`L ${curr.x} ${curr.y}`)
      continue
    }
    const inX = curr.x - ((curr.x - prev.x) / lenIn) * trim
    const inY = curr.y - ((curr.y - prev.y) / lenIn) * trim
    const outX = curr.x + ((next.x - curr.x) / lenOut) * trim
    const outY = curr.y + ((next.y - curr.y) / lenOut) * trim
    commands.push(`L ${inX} ${inY} Q ${curr.x} ${curr.y} ${outX} ${outY}`)
  }
  const last = points.at(-1)
  if (last && points.length > 1) {
    commands.push(`L ${last.x} ${last.y}`)
  }
  return commands.join(' ')
}

function longestSegmentMidpoint(points: readonly Point[]): Point {
  let bestLength = -1
  let bestMid: Point = points[0] ?? { x: 0, y: 0 }
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]
    const b = points[i + 1]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length > bestLength) {
      bestLength = length
      bestMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    }
  }
  return bestMid
}

export function getSmoothStepPath(
  p: PathParams & {
    centerX?: number
    centerY?: number
    borderRadius?: number
    offset?: number
    stepPosition?: number
  },
): PathResult {
  const start: Point = { x: p.sourceX, y: p.sourceY }
  const end: Point = { x: p.targetX, y: p.targetY }
  const startSide = p.sourcePosition ?? 'bottom'
  const endSide = p.targetPosition ?? 'top'
  const margin = p.offset ?? DEFAULT_STUB_MARGIN
  const cornerRadius = p.borderRadius ?? DEFAULT_CORNER_RADIUS
  const split = p.stepPosition ?? 0.5

  const raw = buildOrthogonalWaypoints(
    start,
    end,
    startSide,
    endSide,
    margin,
    split,
    p.centerX,
    p.centerY,
  )
  const points = compactOrthogonalVertices(raw)
  const svgPath = polylineToRoundedSvg(points, cornerRadius)
  const anchor = longestSegmentMidpoint(points)
  const labelX = p.centerX ?? anchor.x
  const labelY = p.centerY ?? anchor.y
  return packResult(svgPath, labelX, labelY, p)
}

export type BuiltinEdgePathKind =
  'default' | 'bezier' | 'simplebezier' | 'straight' | 'step' | 'smoothstep'

export type EdgePathBuilder = (
  params: PathParams & {
    curvature?: number
    offset?: number
    borderRadius?: number
    stepPosition?: number
  },
) => [string, number, number, number, number]

export const edgePathBuilders: Record<BuiltinEdgePathKind, EdgePathBuilder> = {
  default: (params) => getBezierPath(params),
  bezier: (params) => getBezierPath(params),
  simplebezier: (params) => getSimpleBezierPath(params),
  straight: (params) => getStraightPath(params),
  step: (params) => getSmoothStepPath({ ...params, borderRadius: 0 }),
  smoothstep: (params) => getSmoothStepPath(params),
}
