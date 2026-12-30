import { expect, test } from '@playwright/test'
test('edits the label and color of the selected shape and connects its side ports', async ({
  page,
}) => {
  await page.goto('/examples?example=shapes')
  const nodes = page.locator('.freeflow__node')
  await expect(nodes).toHaveCount(12)
  const plusShape = nodes.filter({ hasText: /^Follow-up action$/ })
  await plusShape.locator('.editable-shape').dblclick()
  const target = nodes.locator('input[placeholder="plus"]')
  await target.fill('Schedule drill')
  await target.press('Enter')
  await page.getByRole('button', { name: 'Add rectangle', exact: true }).click()
  const color = page.getByRole('button', { name: 'Set shape color #ef476f' })
  await color.click()
  await expect(
    page.getByLabel('New shape', { exact: true }).locator('path').first(),
  ).toHaveAttribute('fill', '#ef476f')
  await expect(nodes.getByText('Schedule drill')).toBeVisible()
  const source = page.locator(
    '.freeflow__node[data-id="signal"] [data-handle-id="right"]',
  )
  const dest = page.locator(
    '.freeflow__node[data-id="verify"] [data-handle-id="left"]',
  )
  const edges = page.locator('.freeflow__edge')
  await expect(edges).toHaveCount(14)
  const a = await source.boundingBox(),
    b = await dest.boundingBox()
  if (!a || !b) throw new Error('Named shape ports are missing')
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 })
  await page.mouse.up()
  await expect(edges).toHaveCount(15)
})

test('minimap mirrors shape geometry and color after adding, moving and resizing', async ({
  page,
}) => {
  await page.goto('/examples?example=shapes')
  const minimap = page.getByRole('img', { name: 'Shape minimap' })
  await expect(minimap.locator('svg[data-minimap-shape]')).toHaveCount(12)
  await page.getByRole('button', { name: 'Add diamond', exact: true }).click()
  const shape = minimap.locator('svg[data-minimap-shape]').last()
  await expect(minimap.locator('svg[data-minimap-shape]')).toHaveCount(13)
  const selected = page.locator('.freeflow__node.selected')
  await expect(shape.locator('path')).toHaveAttribute(
    'd',
    (await selected.locator('.editable-shape svg path').getAttribute('d'))!,
  )
  await page.getByRole('button', { name: 'Set shape color #ef476f' }).click()
  await expect(shape.locator('path')).toHaveAttribute('fill', '#ef476f')
  await expect(shape).toHaveAttribute('x', '-315')
  const node = await selected.boundingBox()
  if (!node) throw new Error('Selected shape is missing')
  await page.mouse.move(node.x + node.width / 2, node.y + node.height / 2)
  await page.mouse.down()
  await page.mouse.move(
    node.x + node.width / 2 + 35,
    node.y + node.height / 2,
    { steps: 8 },
  )
  await page.mouse.up()
  await expect(shape).not.toHaveAttribute('x', '-315')
  const resize = selected.getByRole('button', {
    name: 'Resize node from bottom-right',
  })
  const handle = await resize.boundingBox()
  if (!handle) throw new Error('Resize handle is missing')
  const viewport = page.viewportSize()
  if (!viewport) throw new Error('Missing browser viewport')
  expect(handle.x).toBeGreaterThanOrEqual(0)
  expect(handle.y).toBeGreaterThanOrEqual(0)
  expect(handle.x + handle.width).toBeLessThanOrEqual(viewport.width)
  expect(handle.y + handle.height).toBeLessThanOrEqual(viewport.height)
  await expect(shape).toHaveAttribute('width', '120')
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(
    handle.x + handle.width / 2 + 30,
    handle.y + handle.height / 2 + 20,
    { steps: 8 },
  )
  await page.mouse.up()
  await expect(shape).not.toHaveAttribute('width', '120')
})
