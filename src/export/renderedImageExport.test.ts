import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { exportRenderedSvg } from './renderedImageExport'

let canvas: HTMLDivElement, viewport: HTMLDivElement, node: HTMLDivElement
const fontsDescriptor = Object.getOwnPropertyDescriptor(document, 'fonts')
beforeEach(() => {
  // Rendering and external stylesheets are exercised by the Chromium export test.
  vi.stubGlobal(
    'getComputedStyle',
    (element: HTMLElement | SVGElement) => element.style,
  )
  vi.stubGlobal(
    'DOMMatrixReadOnly',
    class {
      a = 1
    },
  )
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: Object.assign([], { ready: Promise.resolve() }),
  })
  canvas = document.createElement('div')
  viewport = document.createElement('div')
  viewport.className = 'freeflow__viewport'
  node = document.createElement('div')
  node.className = 'freeflow__node'
  viewport.append(node)
  canvas.append(viewport)
  document.body.append(canvas)
  vi.spyOn(node, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(30, 40, 120, 60),
  )
})
afterEach(() => {
  canvas.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (fontsDescriptor) Object.defineProperty(document, 'fonts', fontsDescriptor)
  else Reflect.deleteProperty(document, 'fonts')
})
it('exports visible text and live input state with fixed image bounds', async () => {
  node.textContent = 'Pending'
  const note = document.createElement('textarea')
  note.value = 'edited note'
  const text = document.createElement('input')
  text.value = 'Build'
  text.setAttribute('style', 'color: red')
  const hidden = document.createElement('span')
  hidden.style.display = 'none'
  hidden.textContent = 'omitted'
  const textLink = document.createElement('a')
  textLink.href = 'https://example.test/'
  textLink.textContent = 'Details'
  node.append(note, text, hidden, textLink)
  const { svg, bounds } = await exportRenderedSvg(canvas)
  expect(bounds).toEqual({ width: 1024, height: 768 })
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  expect(doc.querySelector('textarea')?.textContent).toBe('edited note')
  expect(doc.querySelector('input')?.getAttribute('value')).toBe('Build')
  expect(doc.querySelector('a')?.hasAttribute('href')).toBe(false)
  expect(svg).toContain('Pending')
  expect(svg).not.toContain('omitted')
})
it('fails clearly for a missing viewport, empty graph and hidden viewport', async () => {
  await expect(exportRenderedSvg(node)).rejects.toThrow(
    'viewport is unavailable',
  )
  const original = node.getBoundingClientRect
  node.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0)
  await expect(exportRenderedSvg(canvas)).rejects.toThrow('visible content')
  node.getBoundingClientRect = original
  viewport.style.display = 'none'
  await expect(exportRenderedSvg(canvas)).rejects.toThrow('viewport is hidden')
})
it('keeps graph marker fragments and embedded images self-contained', async () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const clip = document.createElementNS(svg.namespaceURI, 'clipPath')
  clip.id = 'mask'
  const use = document.createElementNS(svg.namespaceURI, 'use')
  use.setAttribute('href', '#mask')
  const image = document.createElementNS(svg.namespaceURI, 'image')
  image.setAttribute('href', 'data:image/png;base64,AA==')
  svg.append(clip, use, image)
  node.append(svg)
  const result = await exportRenderedSvg(canvas)
  expect(result.svg).toContain('href="#mask"')
  expect(result.svg).toContain('data:image/png;base64,AA==')
})
it('rejects a failed image decode before producing a partial export', async () => {
  const img = document.createElement('img')
  img.src = 'https://example.test/picture.png'
  Object.defineProperty(img, 'decode', {
    value: () => Promise.reject(new Error('decode failure')),
  })
  node.append(img)
  await expect(exportRenderedSvg(canvas)).rejects.toThrow(
    'Unable to decode image',
  )
})
it('reports unavailable stylesheets for fonts used in the scene', async () => {
  node.style.fontFamily = 'WorkflowMono'
  const fonts = Object.assign([{ family: 'WorkflowMono', status: 'loaded' }], {
    ready: Promise.resolve(),
  })
  Object.defineProperty(document, 'fonts', { value: fonts, configurable: true })
  await expect(exportRenderedSvg(canvas)).rejects.toThrow(
    'Unable to find the source of a font',
  )
  fonts[0].status = 'error'
  await expect(exportRenderedSvg(canvas)).rejects.toThrow(
    'Unable to load a font',
  )
})
