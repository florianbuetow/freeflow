import { expect, test } from '@playwright/test'

test('pen pressure changes the outline of otherwise identical freehand traces', async ({
  page,
}) => {
  await page.goto('/examples?example=freehand-draw')
  const surface = page.getByLabel('draw surface')
  await surface.scrollIntoViewIfNeeded()
  const box = await surface.boundingBox()
  if (!box) throw new Error('Drawing surface is missing')
  const driver = await page.context().newCDPSession(page)
  for (const [offset, force] of [
    [0, 0.12],
    [80, 0.9],
  ]) {
    const x = box.x + 50,
      y = box.y + 55 + offset
    await driver.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      pointerType: 'pen',
      button: 'left',
      buttons: 1,
      clickCount: 1,
      force,
    })
    for (let i = 1; i < 9; i++)
      await driver.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: x + i * 6,
        y: y + i * 2,
        pointerType: 'pen',
        buttons: 1,
        force,
      })
    await driver.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: x + 48,
      y: y + 16,
      pointerType: 'pen',
      button: 'left',
      buttons: 0,
      clickCount: 1,
    })
  }
  const lines = page.locator('.flow-node__drawing path')
  await expect(lines).toHaveCount(4)
  const paths = await lines.evaluateAll((es) =>
    es.map((el) => el.getAttribute('d')),
  )
  expect(paths[2]).toMatch(/ Z$/)
  expect(paths[3]).not.toBe(paths[2])
})
