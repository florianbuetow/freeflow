import { expect, test } from '@playwright/test'
test('shows every initial node and keeps editing controls reachable on mobile', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/examples/feature-overview')
  const canvas = page.getByRole('region', { name: 'Workflow canvas' })
  await expect(canvas).toBeVisible()
  for (const node of await canvas.locator('.flow-node').all())
    await expect(node).toBeInViewport()
  await page.screenshot({ path: info.outputPath('workspace.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await page.getByRole('button', { name: 'Toggle node library' }).click()
  await page.getByRole('button', { name: /Process.*Perform/ }).click()
  await expect(page.getByText('12 nodes · 6 connections')).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
})
