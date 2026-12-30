import type { Graph } from '../freeflow/canvas/model'
import { createSvg } from './svgExport'
import { exportRenderedSvg } from './renderedImageExport'
export { exportRenderedSvg } from './renderedImageExport'
export { exportSvg } from './svgExport'
/** Renders a graph to a browser PNG Blob without introducing a rasterization dependency. */
export async function exportPng(
  graph: Graph,
  canvas?: HTMLElement,
): Promise<Blob> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('PNG export requires a browser document and Image API')
  }

  const { svg, bounds } = canvas
    ? await exportRenderedSvg(canvas)
    : createSvg(graph)
  // Foreign objects need a data URL to keep the canvas origin-clean.
  const source = canvas
    ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    : URL.createObjectURL(
        new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      )

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const loadedImage = new Image()
      loadedImage.onload = () => resolve(loadedImage)
      loadedImage.onerror = () =>
        reject(new Error('Unable to rasterize the SVG export'))
      loadedImage.src = source
    })
    const bitmap = document.createElement('canvas')
    bitmap.width = bounds.width
    bitmap.height = bounds.height
    const context = bitmap.getContext('2d')

    if (!context) {
      throw new Error('PNG export requires a 2D canvas context')
    }

    context.drawImage(image, 0, 0, bounds.width, bounds.height)
    const pngBlob = await new Promise<Blob | null>((resolve) => {
      bitmap.toBlob(resolve, 'image/png')
    })

    if (!pngBlob) {
      throw new Error('Unable to encode the PNG export')
    }

    return pngBlob
  } finally {
    if (!canvas) URL.revokeObjectURL(source)
  }
}
