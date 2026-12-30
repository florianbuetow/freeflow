import { expect, test, type Download, type Page } from '@playwright/test'
test('edits, duplicates, and restores the focused feature overview', async ({
  page,
}) => {
  await page.goto('/examples/feature-overview')
  await expect(
    page.getByRole('heading', { name: 'Feature overview' }),
  ).toBeVisible()
  await page.getByRole('button', { name: /Process.*Perform/ }).click()
  await page.getByRole('textbox', { name: 'Label' }).fill('Ship changes')
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click()
  await expect(page.getByText('13 nodes · 6 connections')).toBeVisible()
  await page.reload()
  await expect(page.getByText('13 nodes · 6 connections')).toBeVisible()
})

test('overview exposes the release checklist controls and live readouts', async ({
  page,
}) => {
  await page.goto('/examples/feature-overview')
  const scene = page.locator('.freeflow__viewport')
  await expect(scene.locator('[data-canvas-node]')).toHaveCount(11)
  const independent = [
    'guide-flow',
    'release-brief',
    'verify-build',
    'publish-release',
    'guide-checklist',
    'release-signal',
    'release-gate',
    'guide-readouts',
    'gate-size',
    'risk-marker',
  ]
  const overlaps = await scene
    .locator(independent.map((id) => `[data-id="${id}"]`).join(','))
    .evaluateAll((elements) =>
      elements.flatMap((element, index) => {
        const first = element.getBoundingClientRect()
        return elements.slice(index + 1).flatMap((other) => {
          const second = other.getBoundingClientRect()
          const width = Math.max(
            0,
            Math.min(first.right, second.right) -
              Math.max(first.left, second.left),
          )
          const height = Math.max(
            0,
            Math.min(first.bottom, second.bottom) -
              Math.max(first.top, second.top),
          )
          return width * height > 1
            ? [
                `${element.getAttribute('data-id')}:${other.getAttribute('data-id')}`,
              ]
            : []
        })
      }),
    )
  expect(overlaps).toEqual([])
  await scene.locator('[data-id="release-signal"]').click()
  await scene
    .getByRole('toolbar', { name: 'Node symbol' })
    .getByRole('button', { name: '🧪' })
    .click()
  await expect(scene.locator('[data-id="release-signal"]')).toHaveAttribute(
    'aria-label',
    '🧪 node',
  )
  await scene.locator('[data-id="release-gate"]').click()
  await scene.getByLabel('Node width').fill('120')
  await expect(scene.locator('[data-id="release-gate"]')).toHaveCSS(
    'width',
    '120px',
  )
  await expect(scene.getByText(/^Risk x:/)).toBeVisible()
})

async function downloadImage(page: Page, ext: 'PNG' | 'SVG'): Promise<Buffer> {
  const item = page.getByRole('button', { name: 'Download ' + ext })
  if (!(await item.isVisible()))
    await page.getByRole('button', { name: 'Download', exact: true }).click()
  const downloaded = page.waitForEvent('download')
  await item.click()
  const file: Download = await downloaded
  expect(file.suggestedFilename()).toBe('Image export.' + ext.toLowerCase())
  const stream = await file.createReadStream()
  if (!stream) throw new Error('Expected downloaded image')
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

test('exports a diagram as PNG and SVG with stable framing after changing the camera', async ({
  page,
}) => {
  await page.goto('/examples/export-image')
  const surface = page.locator('.flow-canvas')
  const scene = surface.locator('.freeflow__viewport')
  const colors = [
    [214, 27, 105],
    [45, 202, 80],
    [16, 86, 241],
    [244, 176, 21],
  ]
  await scene.evaluate(
    (viewport, [badgeColor, labelColor, edgeColor, markerColor]) => {
      const node = viewport.querySelector('.freeflow__node')
      const edge = viewport.querySelector<SVGPathElement>(
        '.freeflow__edge-path',
      )
      const marker = viewport.querySelector<SVGPathElement>('marker path')
      if (!node || !edge || !marker)
        throw new Error('Missing fixture graph visuals')
      const fill = (rgb: number[]) => 'rgb(' + rgb.join(',') + ')'
      const badge = document.createElement('span')
      badge.textContent = 'Rendered custom badge'
      badge.style.cssText = 'position: absolute; top: 4px; left: 12px'
      badge.style.backgroundColor = fill(badgeColor)
      node.append(badge)
      const label = document.createElement('div')
      label.className = 'freeflow__edge-label-renderer'
      const text = document.createElement('span')
      text.textContent = 'Rendered HTML edge label'
      text.style.cssText = 'position: absolute; top: 158px; left: 240px'
      text.style.backgroundColor = fill(labelColor)
      label.append(text)
      viewport.append(label)
      edge.setAttribute('d', 'M 224 206 L 250 130 L 275 130 L 290 110')
      edge.style.stroke = fill(edgeColor)
      edge.style.strokeWidth = '4px'
      marker.style.fill = fill(markerColor)
    },
    colors,
  )
  const initialCamera = await scene.getAttribute('style')
  const first = await downloadImage(page, 'PNG')
  await expect(scene).toHaveAttribute('style', initialCamera ?? '')
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
  const box = await surface.boundingBox()
  if (!box) throw new Error('Expected visible graph canvas')
  await page.keyboard.down('Space')
  await page.mouse.move(box.x + 12, box.y + 12)
  await page.mouse.down()
  await page.mouse.move(box.x + 52, box.y + 38, { steps: 4 })
  await page.mouse.up()
  await page.keyboard.up('Space')
  const updatedCamera = await scene.getAttribute('style')
  expect(updatedCamera).not.toBe(initialCamera)
  const second = await downloadImage(page, 'PNG')
  const svg = (await downloadImage(page, 'SVG')).toString('utf8')
  expect(svg.includes('Rendered custom badge')).toBe(true)
  expect(svg.includes('Rendered HTML edge label')).toBe(true)
  expect(svg.includes('M 224 206 L 250 130 L 275 130 L 290 110')).toBe(true)
  expect(svg.includes('<marker')).toBe(true)
  await expect(scene).toHaveAttribute('style', updatedCamera ?? '')
  const decode = (data: Buffer) =>
    page.evaluate(
      async ({ base64, palette }) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + base64
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Image inspection requires a 2D context')
        context.drawImage(img, 0, 0)
        const { data: pixels } = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height,
        )
        return {
          width: canvas.width,
          height: canvas.height,
          background: [...pixels.slice(0, 4)],
          colorCounts: palette.map(([red, green, blue]) => {
            let count = 0
            for (let i = 0; i < pixels.length; i += 4) {
              if (
                pixels[i] === red &&
                pixels[i + 1] === green &&
                pixels[i + 2] === blue
              )
                count += 1
            }
            return count
          }),
        }
      },
      { base64: data.toString('base64'), palette: colors },
    )
  const before = await decode(first)
  const after = await decode(second)
  expect(after).toEqual(before)
  expect(before.width).toBe(1024)
  expect(before.height).toBe(768)
  expect(before.background).toEqual([26, 54, 93, 255])
  for (const count of before.colorCounts) expect(count).toBeGreaterThan(10)
})

test('reports an unavailable rendered asset during browser export', async ({
  page,
}) => {
  await page.route('**/missing-export-image.png', (route) =>
    route.fulfill({ status: 404 }),
  )
  await page.goto('/examples/export-image')
  await page
    .locator('.freeflow__node')
    .first()
    .evaluate((node) => {
      if (!(node instanceof HTMLElement))
        throw new Error('Expected a rendered node')
      node.style.backgroundImage = 'url(/missing-export-image.png)'
    })
  const item = page.getByRole('button', { name: 'Download PNG' })
  if (!(await item.isVisible()))
    await page.getByRole('button', { name: 'Download', exact: true }).click()
  await item.click()
  await expect(page.getByRole('alert')).toHaveText(
    /Unable to embed image export asset.*missing-export-image/,
  )
})

test('reports an unavailable web font during browser export', async ({
  page,
}) => {
  await page.route('**/missing-export-font.woff2', (route) =>
    route.fulfill({ status: 404 }),
  )
  await page.goto('/examples/export-image')
  await expect(page.locator('.flow-node__content strong').first()).toBeVisible()
  await page.addStyleTag({
    content: `@font-face { font-family: "Export Fixture"; src: url(/missing-export-font.woff2); }
    .flow-node__content strong { font-family: "Export Fixture", sans-serif; }`,
  })
  const item = page.getByRole('button', { name: 'Download SVG' })
  if (!(await item.isVisible()))
    await page.getByRole('button', { name: 'Download', exact: true }).click()
  await item.click()
  await expect(page.getByRole('alert')).toHaveText(
    'Unable to load a font used by the exported graph',
  )
})

test('round-trips a graph interchange document through the File and Export controls', async ({
  page,
}) => {
  const graph = {
    viewport: { x: 14, y: 25, zoom: 0.8 },
    nodes: [
      {
        id: 'parent',
        type: 'group',
        position: { x: 100, y: 80 },
        data: { label: 'Group' },
        width: 240,
        height: 160,
      },
      {
        id: 'child',
        type: 'custom',
        parentId: 'parent',
        position: { x: 50, y: 42 },
        origin: [0.5, 0.5],
        data: { label: '注文', metadata: { code: 15 } },
        width: 90,
        height: 50,
        draggable: false,
        sourcePosition: 'bottom',
        handles: [
          { id: 'out', type: 'source', position: 'bottom', x: 45, y: 50 },
        ],
        style: { color: '#005599' },
      },
      {
        id: 'end',
        position: { x: 520, y: 130 },
        data: { label: 'Sink' },
        hidden: true,
      },
    ],
    edges: [
      {
        id: 'a-b',
        source: 'child',
        sourceHandle: 'out',
        target: 'end',
        markerEnd: { type: 'arrowclosed' },
        animated: true,
        data: { rate: 3 },
      },
    ],
  }
  await page.goto('/examples/save-restore')
  await page.locator('input[type=file]').setInputFiles({
    name: 'Imported.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(graph)),
  })
  await expect(
    page.getByRole('button', { name: 'source out on 注文' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Freeflow JSON', exact: true }).click()
  const download = await pending,
    stream = await download.createReadStream()
  expect(download.suggestedFilename()).toMatch(/\.freeflow\.json$/)
  if (!stream) throw new Error('Expected downloaded JSON')
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  expect(JSON.parse(Buffer.concat(chunks).toString('utf8'))).toEqual(graph)
})

test('exports live controls and bitmap content without serializing password values', async ({
  page,
}) => {
  await page.goto('/examples/export-image')
  await page
    .locator('.freeflow__node')
    .first()
    .evaluate((node) => {
      const checked = document.createElement('input')
      checked.type = 'checkbox'
      checked.checked = true
      checked.id = 'capture-checkbox'
      const password = document.createElement('input')
      password.type = 'password'
      password.value = 'synthetic-form-value'
      password.id = 'capture-password'
      const select = document.createElement('select')
      select.id = 'capture-select'
      select.append(
        new Option('First', 'first', true),
        new Option('Second', 'second'),
      )
      select.value = 'second'
      const bitmap = document.createElement('canvas')
      bitmap.width = 6
      bitmap.height = 6
      const context = bitmap.getContext('2d')
      if (!context) throw Error('Missing canvas context')
      context.fillRect(0, 0, 6, 6)
      node.append(checked, password, select, bitmap)
    })
  const svg = (await downloadImage(page, 'SVG')).toString('utf8')
  expect(svg).not.toContain('synthetic-form-value')
  expect(
    await page.evaluate((text) => {
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
      return [
        doc.querySelector('#capture-checkbox')?.hasAttribute('checked'),
        doc.querySelector('#capture-password')?.getAttribute('value'),
        doc
          .querySelector('#capture-select option[selected]')
          ?.getAttribute('value'),
        !!doc.querySelector('img[src^="data:image/png;base64,"]'),
      ]
    }, svg),
  ).toEqual([true, '•'.repeat('synthetic-form-value'.length), 'second', true])
})
