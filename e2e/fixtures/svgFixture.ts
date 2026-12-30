import type { Locator } from '@playwright/test'

export async function svgCoordinates(canvas: Locator) {
  await canvas.scrollIntoViewIfNeeded()
  const transform = await canvas.evaluate((svg) => {
    if (!(svg instanceof SVGSVGElement))
      throw new Error('Expected an SVG fixture')
    const matrix = svg.getScreenCTM()
    if (!matrix) throw new Error('Missing fixture viewport transform')
    const { a, b, c, d, e, f } = matrix
    return { a, b, c, d, e, f }
  })
  return (x: number, y: number) => ({
    x: transform.a * x + transform.c * y + transform.e,
    y: transform.b * x + transform.d * y + transform.f,
  })
}
