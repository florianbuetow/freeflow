import { expect, test } from '@playwright/test'

for (const width of [1440, 390]) {
  test(
    'home gives each feature its own lazy mini-canvas and unified catalog at ' +
      width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await expect(
        page.getByRole('heading', { name: /Interactive graphs for React/ }),
      ).toBeInViewport()
      const results = page.getByRole('region', { name: 'Feature results' })
      await expect(results.locator('article')).toHaveCount(92)
      // First cards mount their own live mini-canvas
      const workflowCard = results.locator('article[data-feature="workflow"]')
      await expect(workflowCard.locator('.land-card-canvas')).toBeVisible()

      // Clicking a workflow template card maximises it into a full-view dialog
      const miniBox = await workflowCard
        .locator('.land-card-canvas')
        .boundingBox()
      await workflowCard
        .getByRole('button', { name: 'Workflow', exact: true })
        .click()
      const dialog = page.getByRole('dialog', { name: 'Workflow full view' })
      await expect(dialog).toBeVisible()
      await expect(
        dialog.getByRole('button', { name: 'Run workflow' }),
      ).toBeVisible()
      await expect(dialog.locator('.flow-canvas__surface')).toHaveCSS(
        'cursor',
        'grab',
      )
      await dialog
        .locator('.flow-canvas__surface')
        .click({ button: 'right', position: { x: 100, y: 80 } })
      await expect(
        page.getByRole('menuitem', { name: 'Auto arrange' }),
      ).toBeVisible()
      await page.getByRole('menuitem', { name: 'Auto arrange' }).click()
      const fullBox = await dialog
        .locator('.land-maximised-canvas')
        .boundingBox()
      expect(fullBox!.height).toBeGreaterThan(miniBox!.height)
      await dialog.getByRole('button', { name: 'Close Workflow' }).click()
      await expect(dialog).toHaveCount(0)

      await page.getByLabel('Find a feature').fill('obstacle-aware routing')
      await expect(results.locator('article')).toHaveCount(1)
      await results
        .getByRole('link', { name: 'Read guide for Obstacle-Aware Routing' })
        .click()
      const docs = page.locator('#documentation')
      await expect(
        docs.getByRole('heading', {
          name: 'Obstacle-Aware Routing',
          exact: true,
        }),
      ).toBeInViewport()
      await expect(page).toHaveURL('/')

      await docs.getByRole('link', { name: 'Open live example' }).click()
      const card = results.locator(
        'article[data-feature="example:edge-routing"]',
      )
      await expect(card).toBeInViewport()
      await expect(card.locator('.freeflow__viewport')).toHaveCount(1)
      await expect(card.locator('iframe')).toHaveCount(0)
      await expect(page).toHaveURL('/')

      await page
        .getByRole('navigation', { name: 'Page sections' })
        .getByRole('link', { name: 'Docs' })
        .click()
      await docs
        .getByRole('link', { name: 'Feature directory', exact: true })
        .click()
      await expect(docs.locator('.docs-list small')).toHaveCount(0)
      await docs
        .getByRole('link', { name: 'API reference', exact: true })
        .click()
      await docs.getByLabel('Find an export').fill('useNodesState')
      await expect(docs.locator('.docs-api')).toHaveCount(1)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width)
    },
  )
}
