import { svgCoordinates } from './fixtures/svgFixture'
import { expect, test, type Page } from '@playwright/test'

async function drag(
  page: Page,
  source: { x: number; y: number },
  target: { x: number; y: number },
) {
  await page.mouse.move(source.x, source.y)
  await page.mouse.down()
  await page.mouse.move(target.x, target.y, { steps: 8 })
  await page.mouse.up()
}

test('example handle gestures validate, create, and connect graph elements', async ({
  page,
}) => {
  await page.goto('/examples?example=validation')
  await page.getByRole('button', { name: 'Connect from Clean' }).click()
  await page.getByRole('button', { name: 'Connect to Publish' }).click()
  await expect(page.getByText('Connection accepted.')).toBeVisible()
  await page.getByRole('button', { name: 'Connect from Clean' }).click()
  await page.getByRole('button', { name: 'Connect to Publish' }).click()
  await expect(page.getByText('That connection already exists.')).toBeVisible()

  await page.goto('/examples?example=edge-drop')
  const pane = page.getByRole('region', { name: 'Workflow canvas' })
  await pane.scrollIntoViewIfNeeded()
  const source = await page
    .getByRole('button', { name: 'Connect from Start here' })
    .boundingBox()
  const canvas = await pane.boundingBox()
  if (!source || !canvas) throw new Error('Edge-drop controls must be visible')
  await drag(
    page,
    { x: source.x + source.width / 2, y: source.y + source.height / 2 },
    { x: canvas.x + canvas.width * 0.72, y: canvas.y + canvas.height * 0.8 },
  )
  await expect(
    page.getByRole('group', { name: 'Created on drop 1 node' }),
  ).toBeVisible()
})

test('database columns connect through their named handles', async ({
  page,
}) => {
  await page.goto('/examples?example=database')
  await page
    .getByRole('button', { name: 'Connect from users.email · text' })
    .click()
  await page
    .getByRole('button', { name: 'Connect to products.name · text' })
    .click()
  await expect(page.getByText('column relation')).toBeVisible()
})

test('temporary edges can be picked up and completed at a target', async ({
  page,
}) => {
  await page.goto('/examples?example=temporary')
  const canvas = page.getByLabel('Temporary edge canvas')
  const at = await svgCoordinates(canvas)
  await drag(page, at(170, 250), at(620, 130))
  await expect(canvas.locator('.ghost')).toHaveCount(1)
  await drag(page, at(620, 130), at(760, 250))
  await expect(canvas.getByText('saved')).toBeVisible()
  await expect(canvas.locator('.ghost')).toHaveClass(/permanent/)
})
