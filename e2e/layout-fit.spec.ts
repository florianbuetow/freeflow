import { expect, test, type Locator } from '@playwright/test'
import { openTemplateFixture } from './fixtures/templateFixture'

async function expectNodesInside(canvas: Locator, nodes: Locator) {
  const bounds = await canvas.boundingBox()
  if (!bounds) throw new Error('Layout canvas is not visible')
  const boxes = await nodes.evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect()
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
      }
    }),
  )
  expect(boxes.length).toBeGreaterThan(1)
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(bounds.x - 1)
    expect(box.right).toBeLessThanOrEqual(bounds.x + bounds.width + 1)
    expect(box.top).toBeGreaterThanOrEqual(bounds.y - 1)
    expect(box.bottom).toBeLessThanOrEqual(bounds.y + bounds.height + 1)
  }
}

test('Graph layouts fit their final graph into the viewport', async ({
  page,
}) => {
  await page.goto('/examples?example=auto-layout')
  await expect(page.getByText('Arranged with Dagre')).toBeVisible()
  await page.getByLabel('Rank gap').fill('400')
  await page.getByRole('button', { name: 'Apply layout' }).click()
  await expect(page.getByText('Arranged with Dagre')).toBeVisible()
  const auto = page.getByRole('region', { name: 'One-Click Auto Arrange demo' })
  await expectNodesInside(
    auto.getByRole('region', { name: 'Workflow canvas' }),
    auto.locator('.flow-node'),
  )

  await page.goto('/examples?example=node-position-animation')
  await page.getByRole('button', { name: 'Next arrangement' }).click()
  await page.waitForTimeout(400)
  const animation = page.getByRole('region', {
    name: 'Motion Along Paths demo',
  })
  await expectNodesInside(
    animation.getByRole('region', { name: 'Workflow canvas' }),
    animation.locator('.flow-node'),
  )
})

test('tree and workflow layouts fit after changing positions', async ({
  page,
}) => {
  await page.goto('/examples?example=dagre-tree')
  await expect(page.getByText('Layout complete')).toBeVisible()
  await page.getByLabel('Direction').selectOption('bottom-to-top')
  await expect(page.getByText('Layout complete')).toBeVisible()
  const hierarchy = page.locator('.hierarchy-demo')
  await expectNodesInside(
    hierarchy.getByRole('region', { name: 'Workflow canvas' }),
    hierarchy.locator('.flow-node'),
  )

  const close = await openTemplateFixture(page, 'workflow')
  try {
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Auto layout' }).click()
    await page.getByRole('button', { name: 'Close settings' }).click()
    const workflow = page.locator('.wf-stage')
    await expectNodesInside(
      workflow.locator('.freeflow'),
      workflow.locator('.freeflow__node'),
    )
  } finally {
    await close()
  }
})
