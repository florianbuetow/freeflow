import { expect, it } from 'vitest'
import { touchesDrawing, strokePath, withinLasso } from './whiteboardGeometry'
const n = {
  id: 'a',
  kind: 'output',
  label: 'A',
  width: 80,
  height: 40,
  x: 0,
  y: 0,
  color: '#ffffff',
}
it('distinguishes partial overlaps, full enclosure, and concave cutouts', () => {
  const partial = [
      { x: 60, y: 10 },
      { x: 120, y: 10 },
      { x: 120, y: 80 },
      { x: 60, y: 80 },
    ],
    full = [
      { x: -5, y: -5 },
      { x: 85, y: -5 },
      { x: 85, y: 45 },
      { x: -5, y: 45 },
    ]
  expect(withinLasso(n, partial, 'partial')).toBe(true)
  expect(withinLasso(n, partial, 'full')).toBe(false)
  expect(withinLasso(n, full, 'full')).toBe(true)
  const notch = [
    ...full.slice(0, 3),
    { x: 50, y: 45 },
    { x: 50, y: 10 },
    { x: 30, y: 10 },
    { x: 30, y: 45 },
    full[3],
  ]
  expect(withinLasso(n, notch, 'full')).toBe(false)
  expect(
    withinLasso({ ...n, freeflow: { selectable: false } }, full, 'partial'),
  ).toBe(false)
})
it('uses pressure to shape the filled stroke and erases against its visible outline', () => {
  const trace = [
    { x: 0, y: 0 },
    { x: 20, y: 10 },
    { x: 40, y: 20 },
    { x: 80, y: 40 },
  ]
  const thin = trace.map((p) => ({ ...p, pressure: 0.1 }))
  const thick = trace.map((p) => ({ ...p, pressure: 0.95 }))
  expect(strokePath(thin)).not.toBe(strokePath(thick))
  expect(strokePath(thick)).toMatch(/ Z$/)
  expect(touchesDrawing([{ x: 20, y: 10 }], thick, 1)).toBe(true)
  expect(touchesDrawing([{ x: 0, y: 80 }], thick, 1)).toBe(false)
  expect(strokePath([])).toBe('')
})
