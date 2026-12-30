import type { PointerEvent } from 'react'
import { expect, it, vi } from 'vitest'
import { svgPoint } from './svgCoordinates'

function point(element: SVGElement, clientX: number, clientY: number) {
  return svgPoint({
    currentTarget: element,
    clientX,
    clientY,
  } as PointerEvent<SVGElement>)
}

function viewport() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  svg.append(path)
  return { svg, path }
}

it('uses the owner SVG inverse affine transform for a nested pointer target', () => {
  const { svg, path } = viewport()
  const inverse = vi.fn(() => ({ a: 2, b: -1, c: 0.5, d: 3, e: -5, f: 8 }))
  Object.defineProperty(svg, 'getScreenCTM', {
    value: () => ({ inverse }),
  })
  expect(point(path, 10, 4)).toEqual({ x: 17, y: 10 })
  expect(point(svg, -10, 4)).toEqual({ x: -23, y: 30 })
  expect(inverse).toHaveBeenCalledTimes(2)
})

it('rejects a detached shape or a viewport without an active screen transform', () => {
  const { svg, path } = viewport()
  Object.defineProperty(svg, 'getScreenCTM', { value: () => null })
  expect(() => point(svg, 0, 0)).toThrow('Missing SVG viewport transform')
  path.remove()
  expect(() => point(path, 0, 0)).toThrow('Missing SVG viewport transform')
})
