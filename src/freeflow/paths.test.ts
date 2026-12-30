import { describe, expect, it } from 'vitest'
import {
  getBezierEdgeCenter,
  getBezierPath,
  getEdgeCenter,
  getSimpleBezierPath,
  getSmoothStepPath,
  getStraightPath,
} from './paths'
import { Position } from './types'

describe('path geometry utilities', () => {
  it('formats straight paths and reports their midpoint', () => {
    const params = { sourceX: 10, sourceY: 20, targetX: -40, targetY: -80 }
    expect(getStraightPath(params)).toEqual([
      'M 10 20 L -40 -80',
      -15,
      -30,
      25,
      50,
    ])
    expect(getEdgeCenter(params)).toEqual([-15, -30, 25, 50])
  })

  it('builds cubic bezier and simple bezier curves with valid centers', () => {
    const [bezier, bx, by, box, boy] = getBezierPath({
      sourceX: 100,
      sourceY: 50,
      targetX: 10,
      targetY: 200,
      sourcePosition: Position.Right,
      targetPosition: Position.Bottom,
      curvature: 0.4,
    })
    expect(bezier).toMatch(/^M 100 50 C .+ 10 200$/)
    expect(Number.isFinite(bx) && Number.isFinite(by)).toBe(true)
    expect(box).toBeCloseTo(Math.abs(bx - 100))
    expect(boy).toBeCloseTo(Math.abs(by - 50))

    const [simple, sx, sy] = getSimpleBezierPath({
      sourceX: 100,
      sourceY: 50,
      targetX: 10,
      targetY: 200,
      sourcePosition: Position.Right,
      targetPosition: Position.Bottom,
    })
    expect(simple).toBe('M 100 50 C 55 50 10 125 10 200')
    expect(sx).toBeCloseTo(38.125)
    expect(sy).toBeCloseTo(96.875)
  })

  it('computes arbitrary cubic Bernstein centers at t = 0.5', () => {
    expect(
      getBezierEdgeCenter({
        sourceX: 0,
        sourceY: 0,
        targetX: 100,
        targetY: 100,
        sourceControlX: 200,
        sourceControlY: -50,
        targetControlX: -20,
        targetControlY: 180,
      }),
    ).toEqual([80, 61.25, 80, 61.25])
  })

  it.each([
    [Position.Right, Position.Left, {}],
    [Position.Right, Position.Right, {}],
    [Position.Left, Position.Left, {}],
    [Position.Left, Position.Right, {}],
    [Position.Right, Position.Bottom, {}],
    [Position.Top, Position.Top, { borderRadius: 0 }],
    [Position.Bottom, Position.Bottom, {}],
    [Position.Top, Position.Bottom, {}],
    [Position.Bottom, Position.Top, { stepPosition: 0.25 }],
    [Position.Left, Position.Bottom, {}],
    [Position.Top, Position.Right, {}],
    [Position.Bottom, Position.Left, {}],
  ] as const)(
    'routes smooth-step paths cleanly from %s to %s',
    (sourcePosition, targetPosition, options) => {
      const [path, lx, ly, ox, oy] = getSmoothStepPath({
        sourceX: 0,
        sourceY: 0,
        targetX: 100,
        targetY: 100,
        sourcePosition,
        targetPosition,
        ...options,
      })
      expect(path.startsWith('M 0 0')).toBe(true)
      expect(path.endsWith('L 100 100')).toBe(true)
      if ('borderRadius' in options && options.borderRadius === 0) {
        expect(path).not.toContain('Q ')
      } else {
        expect(path).toContain('Q ')
      }
      expect(Number.isFinite(lx) && Number.isFinite(ly)).toBe(true)
      expect(ox).toBeCloseTo(Math.abs(lx))
      expect(oy).toBeCloseTo(Math.abs(ly))
    },
  )

  it('honors centerX, centerY, offset, and reversed perpendicular routing', () => {
    const [overridden, lx, ly] = getSmoothStepPath({
      sourceX: 0,
      sourceY: 0,
      targetX: 100,
      targetY: 100,
      sourcePosition: Position.Left,
      targetPosition: Position.Right,
      centerX: 30,
      centerY: 70,
      offset: 16,
    })
    expect(overridden).toContain('-16')
    expect(overridden).toContain('116')
    expect(lx).toBe(30)
    expect(ly).toBe(70)

    const [reversed] = getSmoothStepPath({
      sourceX: 100,
      sourceY: 100,
      targetX: 0,
      targetY: 0,
      sourcePosition: Position.Bottom,
      targetPosition: Position.Left,
    })
    expect(reversed.startsWith('M 100 100')).toBe(true)
    expect(reversed.endsWith('L 0 0')).toBe(true)
  })
})
