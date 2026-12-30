import type { PointerEvent } from 'react'

export function svgPoint(event: PointerEvent<SVGElement>) {
  const element = event.currentTarget
  const root =
    element instanceof SVGSVGElement ? element : element.ownerSVGElement
  const screen = root?.getScreenCTM()
  if (!screen) throw new Error('Missing SVG viewport transform')
  const { a, b, c, d, e, f } = screen.inverse()
  return {
    x: a * event.clientX + c * event.clientY + e,
    y: b * event.clientX + d * event.clientY + f,
  }
}
