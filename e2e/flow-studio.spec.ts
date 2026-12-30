import { expect, test } from '@playwright/test'

test('main page features full-width Flow Studio above demos with live HITL run and new primitive demos', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/')

  // Full-width Flow Studio sits above the Feature directory
  const studioSection = page.locator('#flow-studio')
  const dirSection = page.locator('#features')
  await expect(studioSection).toBeVisible()
  const studioBox = await studioSection.boundingBox()
  const dirBox = await dirSection.boundingBox()
  expect(studioBox).not.toBeNull()
  expect(dirBox).not.toBeNull()
  expect(studioBox!.width).toBeGreaterThan(1300)
  expect(studioBox!.y).toBeLessThan(dirBox!.y)

  // Run Quota Approval HITL workflow directly on the main page
  await studioSection.getByRole('button', { name: /Run workflow/i }).click()
  await expect(
    studioSection.getByText(/Waiting for human decision/i),
  ).toBeVisible()

  await studioSection.getByRole('button', { name: 'Decide' }).first().click()
  const gpuInput = studioSection.getByLabel(/Requested GPUs/i)
  await gpuInput.fill('12')
  await studioSection
    .getByRole('button', { name: 'Approve quota', exact: true })
    .click()

  await expect(
    studioSection.getByText(/Execution log \(\d+ events · completed\)/i),
  ).toBeVisible()

  // Maximise opens Flow Studio as a dedicated full-size single page
  await studioSection
    .getByRole('link', { name: 'Maximise Flow Studio' })
    .click()
  await expect(page).toHaveURL(/\/flow-studio$/)
  const fullStage = page.locator('.ff-fs-fullpage')
  await expect(fullStage).toBeVisible()
  const fullBox = await fullStage.boundingBox()
  expect(fullBox).not.toBeNull()
  expect(fullBox!.width).toBeGreaterThanOrEqual(1430)
  expect(fullBox!.height).toBeGreaterThanOrEqual(950)
  await page.getByRole('link', { name: /Back to Freeflow/i }).click()
  await expect(page).toHaveURL(/\/$/)

  // Verify all 8 new interactive canvas demos appear at the end of the Feature Directory
  const results = page.getByRole('region', { name: 'Feature results' })
  for (const id of [
    'component:typed-ports',
    'component:loop-edges',
    'component:sticky-notes',
    'component:collapsible-nodes',
    'component:dynamic-ports',
    'component:subflow-collapse',
    'component:multi-output',
    'component:portal-variables',
  ]) {
    await expect(results.locator(`article[data-feature="${id}"]`)).toHaveCount(
      1,
    )
  }
})
