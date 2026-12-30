import { afterEach, expect, it, vi } from 'vitest'
import { exportPng } from './imageExport'
import { getTemplate } from '../editor/templates'
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
function browser(failure?: 'image' | 'context' | 'encoding') {
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:diagram')
  class RasterImage {
    onload?: () => void
    onerror?: () => void
    set src(value: string) {
      if (value !== 'blob:diagram') throw new Error('Unexpected image')
      queueMicrotask(() =>
        failure === 'image' ? this.onerror?.() : this.onload?.(),
      )
    }
  }
  vi.stubGlobal('Image', RasterImage)
  const canvas = document.createElement('canvas'),
    context = { drawImage: vi.fn() }
  Object.defineProperty(canvas, 'getContext', {
    value: () => (failure === 'context' ? null : context),
  })
  Object.defineProperty(canvas, 'toBlob', {
    value: (callback: (blob: Blob | null) => void) =>
      callback(
        failure === 'encoding'
          ? null
          : new Blob(['image'], { type: 'image/png' }),
      ),
  })
  const create = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) =>
    tag === 'canvas' ? canvas : create(tag),
  )
  return { revoke, context, canvas }
}
it('rasterizes the SVG at the graph dimensions and releases the temporary URL', async () => {
  const { revoke, context, canvas } = browser(),
    result = await exportPng(getTemplate('product-release'))
  expect(result.type).toBe('image/png')
  expect(canvas.width).toBeGreaterThan(900)
  expect(context.drawImage).toHaveBeenCalledOnce()
  expect(revoke).toHaveBeenCalledWith('blob:diagram')
})
it.each([
  ['image', 'rasterize'],
  ['context', '2D'],
  ['encoding', 'encode'],
] as const)(
  'reports a failed %s operation and releases resources',
  async (failure, reason) => {
    const { revoke } = browser(failure)
    await expect(exportPng(getTemplate('product-release'))).rejects.toThrow(
      reason,
    )
    expect(revoke).toHaveBeenCalledOnce()
  },
)
it('reports when called without browser image support', async () => {
  vi.stubGlobal('Image', undefined)
  await expect(exportPng(getTemplate('blank'))).rejects.toThrow(
    'requires a browser',
  )
})
