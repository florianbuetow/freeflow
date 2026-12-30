import { svgCoordinates } from './fixtures/svgFixture'
import { expect, test, type Page } from '@playwright/test'

async function open(page: Page, id: string) {
  await page.goto(`/examples?example=${id}`)
  await expect(
    page.locator('#playground').getByRole('heading', { level: 1 }),
  ).toBeVisible()
}

async function connect(page: Page, source: string, target: string) {
  await page
    .getByRole('button', { name: `Connect from ${source}`, exact: true })
    .click()
  await page
    .getByRole('button', { name: `Connect to ${target}`, exact: true })
    .click()
}

test('dedicated connection examples enforce limit, cycle, and target rules', async ({
  page,
}) => {
  await open(page, 'connection-limit')
  await connect(page, 'A', 'B')
  await connect(page, 'A', 'C')
  await expect(
    page.getByRole('button', { name: 'Connect from A' }),
  ).toBeDisabled()
  await expect(page.getByText('Connected A to C.')).toBeVisible()
  await expect(page.locator('.freeflow__edge')).toHaveCount(2)

  await open(page, 'prevent-cycles')
  await connect(page, 'C', 'A')
  await expect(page.getByText('Cycle rejected.')).toBeVisible()
  await expect(page.locator('.freeflow__edge')).toHaveCount(2)

  await open(page, 'target-validation')
  await connect(page, 'A', 'C')
  await expect(page.getByText('Validation rejected this target.')).toBeVisible()
  await connect(page, 'A', 'B')
  await expect(page.getByText('Connected A to B.')).toBeVisible()
  await expect(page.locator('.freeflow__edge')).toHaveCount(1)
})

test('dedicated custom edge, label, toolbar, and marker routes perform their actions', async ({
  page,
}) => {
  await open(page, 'custom-edges')
  await page.getByRole('button', { name: 'Remove edge' }).click()
  await expect(page.locator('.freeflow__edge')).toHaveCount(0)

  await open(page, 'edge-label-renderer')
  await page.getByRole('button', { name: 'Interactive HTML label' }).click()
  await expect(
    page.getByRole('button', { name: 'Label clicked' }),
  ).toBeVisible()

  await open(page, 'edge-toolbar')
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Approved' })).toBeVisible()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.locator('.freeflow__edge')).toHaveCount(0)

  await open(page, 'edge-markers')
  await expect(page.locator('.freeflow__edge')).toHaveCount(2)
  await expect(page.locator('#playground marker')).toHaveCount(3)
  await expect(page.getByText('closed arrow')).toBeVisible()
  await expect(page.getByText('open arrow')).toBeVisible()
})

test('delete-on-drop removes the edge through the reconnect lifecycle', async ({
  page,
}) => {
  await open(page, 'delete-edge-drop')
  await page
    .locator('[data-id="feature-edge"] .freeflow__edge-interaction')
    .click({
      force: true,
    })
  const updater = page.locator(
    '[data-id="feature-edge"] .freeflow__edge-updater-target',
  )
  const pane = page.getByRole('button', { name: 'Canvas interaction surface' })
  const paneBox = await pane.boundingBox()
  if (!paneBox) throw new Error('Expected canvas pane')
  await updater.dragTo(pane, {
    force: true,
    targetPosition: { x: paneBox.width / 2, y: paneBox.height - 30 },
  })
  await expect(page.getByText('Edge deleted after drop on pane.')).toBeVisible()
  await expect(page.locator('.freeflow__edge')).toHaveCount(0)
})

test('floating routes differ and dropping a node on the edge splits it', async ({
  page,
}) => {
  await open(page, 'floating-edges')
  const flexible = page.getByLabel('floating edge canvas')
  const before = await flexible.locator('path').getAttribute('d')
  await dragSvgItem(page, 'Target', flexible, 500, 370)
  expect(await flexible.locator('path').getAttribute('d')).not.toBe(before)

  await open(page, 'simple-floating-edges')
  await expect(
    page.getByText('Endpoints use the closest fixed sides.'),
  ).toBeVisible()

  await open(page, 'edge-intersection')
  const canvas = page.getByLabel('intersection edge canvas')
  await dragSvgItem(page, 'Drop me on the edge', canvas, 450, 235)
  await expect(page.getByText('Edge split at dropped node.')).toBeVisible()
  await expect(canvas.locator('path')).toHaveCount(2)
})

async function dragSvgItem(
  page: Page,
  label: string,
  canvas: ReturnType<Page['locator']>,
  targetX: number,
  targetY: number,
) {
  const at = await svgCoordinates(canvas)
  const source = await page.getByText(label, { exact: true }).boundingBox()
  if (!source) throw new Error(`Missing SVG geometry for ${label}`)
  const target = at(targetX, targetY)
  await page.mouse.move(
    source.x + source.width / 2,
    source.y + source.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(target.x, target.y, { steps: 8 })
  await page.mouse.up()
}
