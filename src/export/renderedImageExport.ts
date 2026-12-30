import { diagramScale } from '../freeflow/canvas/sharedDiagram'
import { getViewportForBounds } from '../freeflow/utils'

const imageFrame = {
  width: 1024,
  height: 768,
  padding: 64,
  background: '#1a365d',
}
const excluded =
  'script, style, iframe, object, embed, link, audio, video, [data-node-resize], [data-edge-reconnect]'
const urlPattern = /url\(("[^"]*"|'[^']*'|[^)]+)\)/g

function captureBounds(scene: HTMLElement) {
  const box = scene.getBoundingClientRect()
  const transform = new DOMMatrixReadOnly(getComputedStyle(scene).transform)
  const scale = transform.a * diagramScale(scene.parentElement)
  const visuals = scene.querySelectorAll(
    '.freeflow__node, .flow-canvas__edges > g, .freeflow__edge-label-renderer > *, .freeflow__viewport-portal > *',
  )
  const rectangles = [...visuals]
    .map((item) => item.getBoundingClientRect())
    .filter((rect) => rect.width || rect.height)
  if (rectangles.length === 0 || !Number.isFinite(scale) || scale <= 0) {
    throw new Error('The rendered graph must contain visible content to export')
  }
  const left = Math.min(
    ...rectangles.map((rect) => (rect.left - box.left) / scale),
  )
  const top = Math.min(
    ...rectangles.map((rect) => (rect.top - box.top) / scale),
  )
  const right = Math.max(
    ...rectangles.map((rect) => (rect.right - box.left) / scale),
  )
  const bottom = Math.max(
    ...rectangles.map((rect) => (rect.bottom - box.top) / scale),
  )
  // Round subpixel camera inversion noise so a pan or zoom cannot change framing.
  const normalize = (coordinate: number) => Math.round(coordinate * 16) / 16
  const x = normalize(left)
  const y = normalize(top)
  return { x, y, width: normalize(right) - x, height: normalize(bottom) - y }
}

function normalFamily(value: string) {
  return value
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .toLowerCase()
}

class ExportAssets {
  readonly families = new Set<string>()
  private readonly cache = new Map<string, Promise<string>>()

  private readonly scene: HTMLElement

  constructor(scene: HTMLElement) {
    this.scene = scene
  }

  async embed(value: string, base: string) {
    const matches = [...value.matchAll(urlPattern)]
    if (matches.length === 0) return value
    const replacements = await Promise.all(
      matches.map(async ([, match]) => {
        const url = match.trim().replace(/^['"]|['"]$/g, '')
        return `url("${await this.asset(url, base)}")`
      }),
    )
    let index = 0
    return value.replace(urlPattern, () => replacements[index++])
  }

  asset(source: string, base: string) {
    if (source.startsWith('#')) return Promise.resolve(source)
    const url = new URL(source, base)
    if (url.protocol === 'data:') return Promise.resolve(url.href)
    const reference = new URL(this.scene.ownerDocument.URL)
    if (url.hash) {
      const id = decodeURIComponent(url.hash.slice(1))
      const target = this.scene.ownerDocument.getElementById(id)
      if (target && this.scene.contains(target)) {
        const fragment = url.hash
        url.hash = ''
        reference.hash = ''
        if (url.href === reference.href) return Promise.resolve(fragment)
        url.hash = fragment
      }
    }
    const existing = this.cache.get(url.href)
    if (existing) return existing
    const pending = this.download(url)
    this.cache.set(url.href, pending)
    return pending
  }

  private async download(url: URL) {
    if (!['http:', 'https:', 'blob:'].includes(url.protocol)) {
      throw new Error(`Unsupported image export asset protocol ${url.protocol}`)
    }
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const body = await response.blob()
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Cannot read asset bytes'))
        reader.readAsDataURL(body)
      })
      return data + url.hash
    } catch (error) {
      throw new Error(`Unable to embed image export asset ${url.href}`, {
        cause: error,
      })
    }
  }

  async fonts() {
    const document = this.scene.ownerDocument
    const faces = [...document.fonts].filter(
      (face) =>
        this.families.has(normalFamily(face.family)) &&
        face.status !== 'unloaded',
    )
    if (faces.some((face) => face.status === 'error')) {
      throw new Error('Unable to load a font used by the exported graph')
    }
    const requested = new Set(faces.map((face) => normalFamily(face.family)))
    if (requested.size === 0) return ''
    const embedded = new Set<string>()
    const css: Promise<string>[] = []
    const scan = (rules: CSSRuleList, base: string) => {
      for (const rule of rules) {
        if (rule instanceof CSSFontFaceRule) {
          const family = normalFamily(
            rule.style.getPropertyValue('font-family'),
          )
          if (requested.has(family)) {
            embedded.add(family)
            css.push(this.embed(rule.cssText, base))
          }
        } else if (rule instanceof CSSImportRule && rule.styleSheet) {
          scan(sheetRules(rule.styleSheet), rule.styleSheet.href ?? base)
        } else if (rule instanceof CSSGroupingRule) {
          scan(rule.cssRules, base)
        }
      }
    }
    for (const sheet of document.styleSheets) {
      scan(sheetRules(sheet), sheet.href ?? document.baseURI)
    }
    if ([...requested].some((family) => !embedded.has(family))) {
      throw new Error(
        'Unable to find the source of a font used by the exported graph',
      )
    }
    return (await Promise.all(css)).join('\n')
  }
}

function sheetRules(sheet: CSSStyleSheet): CSSRuleList {
  try {
    return sheet.cssRules
  } catch (error) {
    throw new Error(
      `Unable to access the image export font stylesheet ${sheet.href}`,
      { cause: error },
    )
  }
}

async function cloneVisual(
  source: Element,
  assets: ExportAssets,
): Promise<Element | null> {
  if (
    source.matches(excluded) ||
    !(source instanceof HTMLElement || source instanceof SVGElement)
  ) {
    return null
  }
  const computed = getComputedStyle(source)
  if (computed.display === 'none') return null
  for (const font of computed.fontFamily.split(',')) {
    if (font) assets.families.add(normalFamily(font))
  }
  const clone = source.cloneNode(false) as HTMLElement | SVGElement
  for (const attribute of [...clone.attributes]) {
    const key = attribute.name.toLowerCase()
    if (
      key.startsWith('on') ||
      ['style', 'srcset', 'ping', 'action', 'formaction'].includes(key)
    ) {
      clone.removeAttribute(attribute.name)
    }
  }
  await Promise.all([
    ...[...computed]
      .filter((property) => !property.startsWith('--'))
      .map(async (property) => {
        const value = computed.getPropertyValue(property)
        clone.style.setProperty(
          property,
          value.includes('url(')
            ? await assets.embed(value, source.baseURI)
            : value,
        )
      }),
    ...[...clone.attributes].map(async (attribute) => {
      if (attribute.localName !== 'href') return
      if (source.localName === 'image' || source.localName === 'use') {
        attribute.value = await assets.asset(attribute.value, source.baseURI)
      } else {
        clone.removeAttributeNode(attribute)
      }
    }),
  ])
  clone.style.setProperty('animation', 'none')
  clone.style.setProperty('transition', 'none')
  if (source instanceof HTMLImageElement && clone instanceof HTMLImageElement) {
    try {
      await source.decode()
    } catch (error) {
      throw new Error(
        `Unable to decode image export asset ${source.currentSrc || source.src}`,
        { cause: error },
      )
    }
    clone.src = await assets.asset(
      source.currentSrc || source.src,
      source.baseURI,
    )
  }
  if (source instanceof HTMLCanvasElement) {
    const image = source.ownerDocument.createElement('img')
    image.style.cssText = clone.style.cssText
    image.width = source.width
    image.height = source.height
    image.src = source.toDataURL('image/png')
    return image
  }
  if (source instanceof HTMLInputElement) {
    if (source.type === 'password') {
      clone.setAttribute('type', 'text')
      clone.setAttribute('value', '•'.repeat(source.value.length))
    } else if (source.type === 'file') {
      clone.removeAttribute('value')
    } else {
      clone.setAttribute('value', source.value)
    }
    if (source.type === 'checkbox' || source.type === 'radio')
      clone.toggleAttribute('checked', source.checked)
  }
  if (source instanceof HTMLOptionElement)
    clone.toggleAttribute('selected', source.selected)
  if (source instanceof HTMLTextAreaElement) {
    clone.textContent = source.value
  } else {
    const children = await Promise.all(
      [...source.childNodes].map((child) =>
        child instanceof Element
          ? cloneVisual(child, assets)
          : Promise.resolve(child.cloneNode()),
      ),
    )
    for (const child of children) if (child) clone.appendChild(child)
  }
  return clone
}

export async function exportRenderedSvg(canvas: HTMLElement): Promise<{
  svg: string
  bounds: { width: number; height: number }
}> {
  const scene = canvas.querySelector<HTMLElement>(
    '.freeflow__viewport, .ff-world-geometry',
  )
  if (!scene) throw new Error('The rendered graph viewport is unavailable')
  await canvas.ownerDocument.fonts.ready
  const { width, height, padding, background } = imageFrame
  const { x, y, zoom } = getViewportForBounds(
    captureBounds(scene),
    width,
    height,
    0,
    2,
    padding,
  )
  const assets = new ExportAssets(scene)
  const cloned = await cloneVisual(scene, assets)
  if (!(cloned instanceof HTMLElement))
    throw new Error('The rendered graph viewport is hidden')
  Object.assign(cloned.style, {
    inset: 'auto',
    left: '0',
    top: '0',
    transform: `translate(${x}px, ${y}px) scale(${zoom})`,
  })
  const frame = canvas.ownerDocument.createElement('div')
  frame.style.cssText = `position:relative;overflow:hidden;width:${width}px;height:${height}px`
  frame.style.backgroundColor = background
  const fontCss = await assets.fonts()
  if (fontCss) {
    const style = canvas.ownerDocument.createElement('style')
    style.textContent = fontCss
    frame.appendChild(style)
  }
  frame.appendChild(cloned)
  const contents = new XMLSerializer().serializeToString(frame)
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject width="${width}" height="${height}">${contents}</foreignObject></svg>`,
    bounds: { width, height },
  }
}
