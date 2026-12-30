import { expect, test } from '@playwright/test'

test('selection grouping exposes contextual group and ungroup actions', async ({
  page,
}) => {
  await page.goto('/examples?example=selection-grouping')
  await page.getByRole('button', { name: 'Select Design node' }).click()
  await page.keyboard.down('Shift')
  await page.getByRole('button', { name: 'Select Build node' }).click()
  await page.keyboard.up('Shift')

  await page.getByRole('button', { name: 'Group Nodes' }).click()
  await expect(page.getByText('1 groups')).toBeVisible()
  const group = page.locator('.flow-node--group')
  await expect(group).toHaveCount(1)
  const groupBox = await group.boundingBox()
  const designBox = await page
    .getByRole('group', { name: 'Design node' })
    .boundingBox()
  const buildBox = await page
    .getByRole('group', { name: 'Build node' })
    .boundingBox()
  if (!groupBox || !designBox || !buildBox)
    throw new Error('Grouped elements must have browser bounds')
  expect(groupBox.x).toBeLessThan(designBox.x)
  expect(groupBox.y).toBeLessThan(Math.min(designBox.y, buildBox.y))
  expect(groupBox.x + groupBox.width).toBeGreaterThan(
    Math.max(designBox.x + designBox.width, buildBox.x + buildBox.width),
  )

  await page.getByRole('button', { name: 'Ungroup' }).click()
  await expect(page.getByText('0 groups')).toBeVisible()
  await expect(group).toHaveCount(0)
})

test('dynamic grouping highlights, attaches, and detaches with real pointer drags', async ({
  page,
}) => {
  await page.goto('/examples?example=parent-child-relation')
  const research = page.getByRole('group', { name: 'Research node' })
  const group = page.getByRole('group', { name: 'Delivery phase node' })
  await group.scrollIntoViewIfNeeded()
  const source = await research.boundingBox()
  const target = await group.boundingBox()
  if (!source || !target)
    throw new Error('Dynamic grouping nodes must be visible')

  await page.mouse.move(
    source.x + source.width / 2,
    source.y + source.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    {
      steps: 8,
    },
  )
  await expect(page.getByLabel('Delivery phase drop target')).toBeVisible()
  await page.mouse.up()
  await expect(
    page.getByText('Research is inside Delivery phase'),
  ).toBeVisible()

  const attached = await research.boundingBox()
  const canvas = await page
    .getByRole('region', { name: 'Workflow canvas' })
    .boundingBox()
  if (!attached || !canvas) throw new Error('Attached node must remain visible')
  await page.mouse.move(
    attached.x + attached.width / 2,
    attached.y + attached.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(canvas.x + 70, canvas.y + canvas.height - 70, {
    steps: 8,
  })
  await page.mouse.up()
  await expect(page.getByText('Research is top-level')).toBeVisible()
})
