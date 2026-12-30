export type HandleSideType = 'source' | 'target'

export function isConnectionDirectionValid(
  fromType: HandleSideType,
  toType: HandleSideType,
  connectionMode: 'strict' | 'loose',
): boolean {
  return connectionMode === 'loose'
    ? !(fromType === 'target' && toType === 'target')
    : fromType !== toType
}
