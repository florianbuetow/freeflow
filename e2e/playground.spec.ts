import { expect, test } from '@playwright/test'

test('source viewer displays files from the actual downloadable project', async ({
  page,
}) => {
  await page.goto('/examples?example=auto-layout')
  await page.getByRole('button', { name: 'Code', exact: true }).click()
  await page
    .getByRole('navigation', { name: 'Project files' })
    .getByRole('button', { name: 'package.json', exact: true })
    .click()
  await expect(page.getByLabel('File contents')).toContainText(
    'freeflow-auto-layout',
  )
  await page.getByRole('button', { name: 'Guide', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Implementation guide' }),
  ).toBeVisible()
})

test('one catalog offers the same source and download controls across graph examples', async ({
  page,
}) => {
  await page.goto('/examples?example=auto-layout')
  const menu = page.getByRole('navigation', { name: 'Examples', exact: true })
  for (const [name, id] of [
    [/One-Click Auto Arrange/, 'auto-layout'],
    [/Layered Dagre Layout/i, 'dagre-tree'],
    [/Geometric Shapes/, 'shapes'],
  ] as const) {
    await menu.getByRole('button', { name }).click()
    await expect(
      page.getByRole('link', { name: 'Download project', exact: true }),
    ).toHaveAttribute('href', '/downloads/freeflow-' + id + '.zip')
    await page.getByRole('button', { name: 'Code', exact: true }).click()
    await expect(
      page.getByRole('navigation', { name: 'Project files' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
  }
})
