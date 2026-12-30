export function getLoopEdgePath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  arcOffset = 84,
): string {
  const spanY = Math.max(sourceY, targetY) + arcOffset
  return `M ${sourceX} ${sourceY} C ${sourceX + arcOffset} ${sourceY}, ${sourceX + arcOffset} ${spanY}, ${(sourceX + targetX) / 2} ${spanY} S ${targetX - arcOffset} ${targetY}, ${targetX} ${targetY}`
}

export function getSelfLoopEdgePath(x: number, y: number, radius = 44): string {
  return `M ${x} ${y} C ${x + radius} ${y - radius}, ${x + radius} ${y + radius}, ${x} ${y + 6}`
}
