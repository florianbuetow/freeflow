import { expect, test } from '@playwright/test'
test('feature documentation opens the matching interactive card', async ({
  page,
}) => {
  await page.goto('/docs/features')
  const main = page.getByRole('main')
  await expect(main.getByRole('status')).toHaveText('92 examples')
  const articles = main.locator('.docs-list a')
  await expect(articles).toHaveCount(92)
  const urls = await articles.evaluateAll((links) =>
    links.map((a) => a.getAttribute('href')),
  )
  expect(new Set(urls).size).toBe(92)
  await main.getByLabel('Search features').fill('obstacle-aware routing')
  await main
    .getByRole('link', { name: 'Obstacle-Aware Routing', exact: true })
    .click()
  await expect(
    main.getByRole('heading', { name: 'Obstacle-Aware Routing', exact: true }),
  ).toBeVisible()
  await page.reload()
  await main.getByRole('link', { name: 'Open live example' }).click()
  await expect(page).toHaveURL('/')
  await expect(
    page.locator('article[data-feature="example:edge-routing"]'),
  ).toBeInViewport()
  await expect(
    page.getByRole('region', { name: 'Feature results' }).locator('article'),
  ).toHaveCount(92)
  await expect(
    page.locator(
      'article[data-feature="example:edge-routing"] .land-card-canvas',
    ),
  ).toBeVisible()
})
test('API declarations are searchable on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/docs/api')
  await page.getByLabel('Find an export').fill('useNodesState')
  await page.locator('.docs-api summary').click()
  await expect(page.locator('.docs-api code')).toContainText('useNodesState')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  )
})

test('Freeflow walkthroughs load their local screenshots and stay readable on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const loaded = new Set<string>()
  for (const path of [
    '/docs',
    '/docs/learn',
    '/docs/flow-studio',
    '/docs/workflows',
  ]) {
    await page.goto(path)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1 })).toBeVisible()
    const shots = main.locator('figure img')
    await expect(shots.first()).toBeVisible()
    for (const shot of await shots.all()) {
      await shot.scrollIntoViewIfNeeded()
      const src = await shot.evaluate(async (image: HTMLImageElement) => {
        await image.decode()
        return image.currentSrc
      })
      expect(new URL(src).origin).toBe(new URL(page.url()).origin)
      loaded.add(src)
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390)
  }
  expect(loaded.size).toBe(7)
})

test('the production site publishes bundled licenses and source instructions', async ({
  page,
}) => {
  await page.goto('/')
  const link = page.getByRole('link', { name: 'Third-party notices' })
  await expect(link).toHaveAttribute('href', '/THIRD-PARTY-NOTICES.txt')
  const response = await page.request.get('/THIRD-PARTY-NOTICES.txt')
  expect(response.ok()).toBe(true)
  const notices = await response.text()
  const license = await page.request.get('/LICENSE.txt')
  expect(await license.text()).toContain('MIT License')
  for (const name of [
    'libavoid-js',
    'elkjs',
    'react-dom',
    'perfect-freehand',
    'GNU LESSER GENERAL PUBLIC LICENSE',
    'Eclipse Public License',
    'adaptagrams',
    'Stefan Terdell',
    'Vercel Inc.',
  ])
    expect(notices).toContain(name)
})
