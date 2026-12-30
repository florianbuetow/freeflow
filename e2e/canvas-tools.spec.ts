import { expect, test } from '@playwright/test'
test('overview exposes the grouped toolbar, resize handles, dimensions and live position', async ({
  page,
}) => {
  await page.goto('/examples/feature-overview')
  const scene = page.locator('.freeflow__viewport')
  await expect(scene.locator('[data-canvas-node]')).toHaveCount(11)
  await expect(scene.locator('.freeflow__edge')).toHaveCount(6)
  await scene.locator('[data-id="release-signal"]').click()
  await scene
    .getByRole('toolbar', { name: 'Node symbol' })
    .getByRole('button', { name: '✅' })
    .click()
  await expect(scene.locator('[data-id="release-signal"]')).toHaveAttribute(
    'aria-label',
    '✅ node',
  )
  await scene.locator('[data-id="release-gate"]').click()
  await expect(scene.locator('[data-node-resize]')).toHaveCount(4)
  await scene.getByLabel('Node width').fill('120')
  await expect(scene.locator('[data-id="release-gate"]')).toHaveCSS(
    'width',
    '120px',
  )
  await page.getByRole('button', { name: 'Toggle interactivity' }).click()
  await expect(
    page.getByRole('button', { name: 'Toggle interactivity' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(scene.locator('[data-node-resize]')).toHaveCount(0)
})
test('shape artwork fills the logical node bounds, including wide and short shapes', async ({
  page,
}) => {
  await page.goto('/examples?example=shapes')
  const nodes = page.locator('.shape-stage .flow-node')
  await expect(nodes).toHaveCount(12)
  for (const node of await nodes.all()) {
    const a = await node.boundingBox(),
      b = await node.locator('.editable-shape > svg').boundingBox()
    if (!a || !b) throw Error('Missing shape bounds')
    expect(Math.abs(a.width - b.width)).toBeLessThan(1)
    expect(Math.abs(a.height - b.height)).toBeLessThan(1)
  }
})
test('eraser previews a pending hit before committing deletion', async ({
  page,
}) => {
  await page.goto('/examples/eraser')
  const node = page.locator('[data-canvas-node="1"]')
  const bounds = await node.boundingBox()
  if (!bounds) throw Error('Missing eraser fixture')
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2
  await page.mouse.move(x - 10, y)
  await page.mouse.down()
  await page.mouse.move(x, y)
  await expect(page.locator('[data-erase-preview="1"]')).toBeVisible()
  await expect(node).toBeVisible()
  await page.mouse.up()
  await expect(node).toHaveCount(0)
})
