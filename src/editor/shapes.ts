export const shapePaths = {
  rectangle: 'M1 1H99V99H1Z',
  'round-rectangle':
    'M14 1H86Q99 1 99 14V86Q99 99 86 99H14Q1 99 1 86V14Q1 1 14 1Z',
  'arrow-rectangle': 'M1 1H83L99 50 83 99H1Z',
  plus: 'M34 1H66V34H99V66H66V99H34V66H1V34H34Z',
  circle: 'M50 1a49 49 0 1 1 0 98 49 49 0 1 1 0-98Z',
  diamond: 'M50 1 99 50 50 99 1 50Z',
  hexagon: 'M25 1H75L99 50 75 99H25L1 50Z',
  parallelogram: 'M25 1H99L75 99H1Z',
  cylinder:
    'M1 15C1 -3 99 -3 99 15V85C99 103 1 103 1 85ZM1 15C1 33 99 33 99 15',
  document: 'M1 1H99V84C65 66 40 112 1 90Z',
  triangle: 'M50 1 99 99H1Z',
  stadium: 'M26 1H74C108 1 108 99 74 99H26C-8 99 -8 1 26 1Z',
}
export function shapePath(kind: string) {
  const key = kind.slice(6)
  return kind.startsWith('shape-') && Object.hasOwn(shapePaths, key)
    ? shapePaths[key as keyof typeof shapePaths]
    : undefined
}
