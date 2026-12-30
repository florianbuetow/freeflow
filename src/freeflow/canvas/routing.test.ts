import { describe, expect, it } from 'vitest'
import { routeEdge } from './routing'
import type { FlowNode } from './model'
const node = (id: string, x: number, y: number): FlowNode => ({
  id,
  x,
  y,
  width: 60,
  height: 40,
  kind: 'process',
  label: id,
  color: '#ffffff',
})
describe('Orthogonal routing', () => {
  it('uses a straight segment when the handles face each other', () => {
    const a = node('a', 0, 0),
      b = node('b', 200, 0)
    expect(routeEdge(a, b, [a, b])).toEqual([
      { x: 60, y: 20 },
      { x: 200, y: 20 },
    ])
  })
  it('finds an orthogonal detour around an intervening node', () => {
    const a = node('a', 0, 0),
      b = node('b', 300, 0),
      block = node('block', 120, 0)
    const path = routeEdge(a, b, [a, b, block])
    expect(path.length).toBeGreaterThan(2)
    for (let i = 1; i < path.length; i++) {
      const p = path[i - 1],
        q = path[i]
      expect(p.x === q.x || p.y === q.y).toBe(true)
      expect(
        Math.max(p.x, q.x) > block.x &&
          Math.min(p.x, q.x) < block.x + 60 &&
          Math.max(p.y, q.y) > 0 &&
          Math.min(p.y, q.y) < 40,
      ).toBe(false)
    }
  })
})
it('routes from an offset bottom port into a top port around a moving obstacle', () => {
  const a = node('a', 0, 0),
    b = node('b', 0, 240),
    block = node('block', 0, 100)
  const start = { x: 17, y: 40 },
    end = { x: 42, y: 240 }
  const path = routeEdge(a, b, [a, b, block], start, end, 'bottom', 'top')
  expect(path[0]).toEqual(start)
  expect(path[1].x).toBe(start.x)
  expect(path[1].y).toBeGreaterThan(start.y)
  expect(path.at(-2)?.x).toBe(end.x)
  expect(path.at(-2)?.y).toBeLessThan(end.y)
  expect(path.some((p) => p.x <= -12 || p.x >= 72)).toBe(true)
  expect(
    routeEdge(a, b, [a, b, { ...block, x: 200 }], start, end, 'bottom', 'top'),
  ).not.toEqual(path)
})
