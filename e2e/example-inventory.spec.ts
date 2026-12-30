import { expect, test, type Page } from '@playwright/test'
import { exampleCatalog } from '../src/examples/inventory'
import { svgCoordinates } from './fixtures/svgFixture'

test.use({ viewport: { width: 1280, height: 900 } })

async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await page.mouse.up()
}

const interactions: Record<string, (page: Page) => Promise<void>> = {
  'Header-Only Dragging': async (page) => {
    const handle = page.getByText('Drag from this header', { exact: false })
    await handle.scrollIntoViewIfNeeded()
    const bounds = await handle.boundingBox()
    if (!bounds) throw new Error('Missing node drag handle')
    const from = { x: bounds.x + bounds.width / 2, y: bounds.y + 10 }
    const card = page.locator('.drag-handle-demo article')
    const before = await card.getAttribute('style')
    if (!before) throw new Error('Missing node position')
    await drag(page, from, { x: from.x + 45, y: from.y + 55 })
    await expect(card).not.toHaveAttribute('style', before)
  },
  'Free Rotation': async (page) => {
    const handle = page.locator('.rotate-handle')
    await handle.scrollIntoViewIfNeeded()
    const bounds = await handle.boundingBox()
    if (!bounds) throw new Error('Missing node rotation handle')
    const from = {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    }
    await drag(page, from, { x: from.x + 95, y: from.y + 25 })
    await expect(page.locator('.rotatable-node')).not.toHaveAttribute(
      'transform',
      /rotate\(0 /,
    )
  },
  'Large Graph Benchmark': async (page) => {
    await page.getByRole('slider', { name: 'Rendered nodes' }).fill('900')
    await expect(
      page.getByLabel('Stress test graph').locator('circle'),
    ).toHaveCount(900)
  },
  'Magnetic Auto-Connect': async (page) => {
    const distance = page.getByRole('slider', { name: 'Connection distance' })
    await distance.fill('200')
    await expect(distance).toHaveValue('200')
    await expect(page.getByText('200px')).toBeVisible()
  },
  'Semantic Level of Detail': async (page) => {
    const zoom = page.getByRole('slider', { name: 'Semantic zoom' })
    const actions = page.getByRole('button', { name: 'Open details' })
    await zoom.fill('0.45')
    await expect(actions).toHaveCount(0)
    await zoom.fill('1.5')
    await expect(actions).toHaveCount(3)
  },
  'Drop Node onto Link': async (page) => {
    const canvas = page.getByLabel('intersection edge canvas')
    const at = await svgCoordinates(canvas)
    const blocker = await page
      .getByText('Drop me on the edge', { exact: true })
      .boundingBox()
    if (!blocker) throw new Error('Missing intersection node')
    await drag(
      page,
      { x: blocker.x + blocker.width / 2, y: blocker.y + blocker.height / 2 },
      at(450, 235),
    )
    await expect(canvas.locator('path')).toHaveCount(2)
  },
  'Perimeter Connectors': (page) => moveFloatingEndpoint(page, 'floating'),
  'Cardinal Connectors': (page) => moveFloatingEndpoint(page, 'simple'),
  'Batch Multi-Connect': async (page) => {
    const canvas = page.getByLabel('Multi connection canvas')
    const at = await svgCoordinates(canvas)
    await drag(page, at(205, 100), at(735, 250))
    await expect(canvas.locator('.advanced-edge.connected')).toHaveCount(2)
  },
  'Draft Preview Links': async (page) => {
    const canvas = page.getByLabel('Temporary edge canvas')
    const at = await svgCoordinates(canvas)
    await drag(page, at(170, 250), at(620, 130))
    await expect(canvas.locator('.ghost')).toHaveCount(1)
    await drag(page, at(620, 130), at(760, 250))
    await expect(canvas.locator('.ghost')).toHaveClass(/permanent/)
  },
  'Collision Avoidance': async (page) => {
    const canvas = page.getByLabel('Node collision canvas')
    const at = await svgCoordinates(canvas)
    await drag(page, at(100, 110), at(410, 150))
    await expect(canvas.locator('.advanced-node').nth(1)).not.toHaveAttribute(
      'transform',
      'translate(390 130)',
    )
  },
  'Nested Group Drop': async (page) => {
    const research = page.getByRole('group', { name: 'Research node' })
    const group = page.getByRole('group', { name: 'Delivery phase node' })
    await group.scrollIntoViewIfNeeded()
    const source = await research.boundingBox()
    const target = await group.boundingBox()
    if (!source || !target) throw new Error('Missing dynamic grouping nodes')
    await drag(
      page,
      { x: source.x + source.width / 2, y: source.y + source.height / 2 },
      { x: target.x + target.width / 2, y: target.y + target.height / 2 },
    )
    await expect(
      page.getByText('Research is inside Delivery phase'),
    ).toBeVisible()
  },
  'Incremental Tree Layout': async (page) => {
    const buttons = page.getByRole('button', { name: 'Add child' })
    await expect(buttons.first()).toBeVisible()
    const count = await buttons.count()
    await buttons.first().click()
    await expect(buttons).toHaveCount(count + 1)
  },
  'One-Click Auto Arrange': async (page) => {
    await expect(page.getByText('Arranged with Dagre')).toBeVisible()
    const nodes = page.locator('.freeflow__node')
    await expect(nodes).toHaveCount(5)
    const positions = () =>
      nodes.evaluateAll((elements) =>
        elements.map((node) => [
          node.getAttribute('data-id'),
          node.getAttribute('style'),
        ]),
      )
    const before = await positions()
    await page.getByLabel('direction').selectOption('left-to-right')
    await expect.poll(positions).not.toEqual(before)
  },
  'Edit History': async (page) => {
    const pane = page.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    const nodes = page.locator('.freeflow__node')
    await expect(nodes).toHaveCount(0)
    await pane.click({ position: { x: 140, y: 110 } })
    await expect(nodes).toHaveCount(1)
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(nodes).toHaveCount(0)
    await page.getByRole('button', { name: 'Redo', exact: true }).click()
    await expect(nodes).toHaveCount(1)
  },
  'Stroke Eraser': async (page) => {
    const node = page.locator('.freeflow__node[data-id="1"]')
    const box = await node.boundingBox()
    if (!box) throw new Error('Missing node to erase')
    const y = box.y + box.height / 2
    await drag(page, { x: box.x + 12, y }, { x: box.x + box.width - 12, y })
    await expect(node).toHaveCount(0)
  },
  'Freeform Lasso Select': async (page) => {
    const node = page.locator('.freeflow__node[data-id="1"]')
    const box = await node.boundingBox()
    if (!box) throw new Error('Missing node to select')
    const left = box.x - 6,
      right = box.x + box.width + 6
    const top = box.y - 6,
      bottom = box.y + box.height + 6
    await page.mouse.move(left, top)
    await page.mouse.down()
    await page.mouse.move(right, top)
    await page.mouse.move(right, bottom)
    await page.mouse.move(left, bottom)
    await page.mouse.move(left, top)
    await page.mouse.up()
    await expect(node).toHaveClass(/selected/)
  },
  'Box Drawing Tool': async (page) => {
    const box = await page.getByLabel('rectangle surface').boundingBox()
    if (!box) throw new Error('Missing surface for drawing rectangles')
    await drag(
      page,
      { x: box.x + 30, y: box.y + 55 },
      { x: box.x + 140, y: box.y + 140 },
    )
    await expect(page.locator('.flow-node__rectangle')).toHaveCount(1)
  },
  'Ink Sketching': async (page) => {
    const surface = page.getByLabel('draw surface')
    await surface.scrollIntoViewIfNeeded()
    const strokes = page.locator('.flow-node__drawing path')
    await expect(strokes).toHaveCount(2)
    const box = await surface.boundingBox()
    if (!box) throw new Error('Missing freehand drawing surface')
    await drag(
      page,
      { x: box.x + 45, y: box.y + 55 },
      { x: box.x + 110, y: box.y + 85 },
    )
    await expect(strokes).toHaveCount(3)
  },
}

async function moveFloatingEndpoint(page: Page, mode: 'floating' | 'simple') {
  const canvas = page.getByLabel(mode + ' edge canvas')
  const at = await svgCoordinates(canvas)
  const target = await page.getByText('Target', { exact: true }).boundingBox()
  if (!target) throw new Error('Missing floating edge endpoint')
  const path = canvas.locator('path')
  const before = await path.getAttribute('d')
  if (!before) throw new Error('Missing floating edge path')
  await drag(
    page,
    { x: target.x + target.width / 2, y: target.y + target.height / 2 },
    at(500, 370),
  )
  await expect(path).not.toHaveAttribute('d', before)
}

async function changeViewport(page: Page) {
  const canvas = page.locator('.flow-canvas:visible').first()
  const viewport = canvas.locator('.freeflow__viewport').first()
  await expect(viewport.locator('.freeflow__node').first()).toBeVisible()
  await canvas.scrollIntoViewIfNeeded()
  const bounds = await canvas.boundingBox()
  if (!bounds) throw new Error('Missing canvas bounds')
  const transform = await viewport.evaluate(
    (element) => getComputedStyle(element).transform,
  )
  const zoom = Number(transform.match(/^matrix\(([-.\d]+)/)?.[1])
  if (!Number.isFinite(zoom)) throw new Error('Missing viewport zoom')
  await page.mouse.move(bounds.x + bounds.width * 0.7, bounds.y + 48)
  await page.keyboard.down('Control')
  try {
    await page.mouse.wheel(0, zoom <= 0.6 ? -120 : 120)
  } finally {
    await page.keyboard.up('Control')
  }
  await expect(viewport).not.toHaveCSS('transform', transform)
}

for (const { name, route } of exampleCatalog) {
  test(name + ' responds to a graph interaction', async ({ page }) => {
    await page.goto(route)
    const interact = interactions[name]
    if (interact) await interact(page)
    else await changeViewport(page)
  })
}
