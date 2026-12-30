import { expect, test } from '@playwright/test'

test('Flow Studio keeps cards, typed ports, controls and execution edges legible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/flow-studio')
  const root = page.locator('.ff-fs-root')
  await root.getByRole('button', { name: 'Dark', exact: true }).click()
  const card = root.locator('.ff-fs-node').first()
  await expect(card.locator('strong').first()).toHaveCSS(
    'color',
    'rgb(241, 245, 249)',
  )
  await expect(root.locator('.flow-canvas')).toHaveCSS(
    'background-color',
    'rgb(15, 23, 42)',
  )
  await expect(root.locator('.freeflow__controls')).toHaveCSS(
    'background-color',
    'rgb(22, 32, 51)',
  )
  const expectCardBounds = () =>
    expect
      .poll(() =>
        root.locator('.flow-node:has(.ff-fs-node)').evaluateAll((nodes) =>
          nodes.every((node) => {
            const rect = node.getBoundingClientRect()
            const content = node
              .querySelector('.ff-fs-node')!
              .getBoundingClientRect()
            return (
              Math.abs(rect.width - content.width) < 2 &&
              Math.abs(rect.height - content.height) < 2
            )
          }),
        ),
      )
      .toBe(true)
  await expectCardBounds()
  const toggle = root.getByRole('button', { name: 'Minimize all' })
  await toggle.click()
  await expect(card).toHaveCSS('width', '196px')
  await expectCardBounds()
  await toggle.click()
  await expect(card).toHaveCSS('width', '264px')
  await expectCardBounds()
  const port = (type: string) =>
    root.locator(`.ff-fs-handle[data-port-type="${type}"]`).first()
  await expect(port('json')).not.toHaveCSS(
    'background-color',
    await port('any').evaluate((el) => getComputedStyle(el).backgroundColor),
  )
  await root.getByRole('button', { name: /Run workflow/i }).click()
  await expect(root.getByText(/Waiting for human decision/i)).toBeVisible()
  await expectCardBounds()
  const running = root
    .locator('.ff-fs-edge--running .freeflow__edge-path')
    .first()
  const completed = root
    .locator('.ff-fs-edge--completed .freeflow__edge-path')
    .first()
  await expect(running).toHaveCSS('stroke-width', '2.5px')
  await expect(completed).not.toHaveCSS(
    'stroke',
    await running.evaluate((el) => getComputedStyle(el).stroke),
  )
  await expect(
    root.locator('.ff-fs-edge--running .flow-edge__hit').first(),
  ).toHaveCSS('stroke', 'rgba(0, 0, 0, 0)')
})

test('native zoom readout sits beside the lock button', async ({ page }) => {
  await page.goto('/canvas/native-drag-drop')
  const demo = page.locator('[data-feature="native:drag-drop"]')
  const lock = demo.getByRole('button', { name: 'Toggle interactivity' })
  await expect(lock).toBeVisible()
  const bounds = await lock.boundingBox()
  const zoom = await demo.getByLabel('Zoom level').boundingBox()
  expect(zoom!.x).toBeGreaterThanOrEqual(bounds!.x + bounds!.width)
})

test('system-dark templates use readable titles and a single zoom readout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/canvas/workflow')
  for (const id of ['workflow', 'ai']) {
    const demo = page.locator(`[data-feature="${id}"]`)
    await demo.scrollIntoViewIfNeeded()
    await expect(
      demo.locator('.wf-block .ff-ui-base-node-title').first(),
    ).toHaveCSS('color', 'rgb(241, 245, 249)')
    await expect(demo.locator('.flow-zoom')).toHaveCount(0)
    await expect(demo.locator('.wf-zoom output')).toBeVisible()
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await demo.scrollIntoViewIfNeeded()
      const canvas = await demo.locator('.flow-canvas').boundingBox()
      const controls = await demo.locator('.freeflow__controls').boundingBox()
      const run = await demo
        .getByRole('button', { name: 'Run workflow', exact: true })
        .boundingBox()
      expect(controls!.y).toBeGreaterThanOrEqual(canvas!.y + canvas!.height)
      expect(run!.y).toBeGreaterThanOrEqual(canvas!.y + canvas!.height)
      expect(
        controls!.x + controls!.width <= run!.x ||
          controls!.y + controls!.height <= run!.y,
      ).toBe(true)
      await expect(
        demo.getByRole('button', { name: 'Run workflow', exact: true }),
      ).toBeInViewport()
    }
    await expect(demo.locator('.wf-dataflow-dashes').first()).toHaveCSS(
      'stroke-width',
      '2.5px',
    )
  }
})

test('directory card styles stay outside the edge catalog and native search', async ({
  page,
}) => {
  await page.goto('/canvas/component-edges')
  const rows = page.locator(
    '[data-feature="component:edges"] .ff-ui-edge-catalog article',
  )
  await expect(rows.first()).toHaveCSS('padding', '0px')
  await expect(rows.first()).toHaveCSS('border-radius', '0px')
  const native = page.locator('[data-feature="native:feature-overview"]')
  await native.scrollIntoViewIfNeeded()
  const search = native.getByRole('textbox', { name: 'Search nodes' })
  await search.focus()
  await expect(native.locator('.searchbox')).not.toHaveCSS('box-shadow', 'none')
})

test('typed showcase ports and Flow Studio ports share type colors', async ({
  page,
}) => {
  await page.goto('/canvas/component-typed-ports')
  const demo = page.locator('[data-feature="component:typed-ports"]')
  const json = demo
    .locator('.ff-typed-handle[data-port-type="json"] .freeflow__handle')
    .first()
  await expect(json).toHaveCSS('width', '8px')
  const color = await json.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  )
  await expect(
    page.locator('.ff-fs-handle[data-port-type="json"]').first(),
  ).toHaveCSS('background-color', color)
  await expect(
    page.locator('.ff-fs-node__port-row .ff-fs-handle').first(),
  ).toHaveAttribute('data-port-type', /\w+/)
})

for (const key of [
  'native-feature-overview',
  'example-edge-routing',
  'example-helper-lines',
]) {
  test(`opening ${key} fits the initial graph in the dialog`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1140, height: 780 })
    await page.goto('/canvas/' + key)
    await page
      .locator(`[data-feature="${key.replace('-', ':')}"]`)
      .getByRole('button', { name: /^Maximise / })
      .click()
    const canvas = page
      .getByRole('dialog', { name: /full view$/ })
      .locator('.flow-canvas')
    await expect
      .poll(() =>
        canvas.evaluate((element) => {
          const bounds = element.getBoundingClientRect()
          const nodes = Array.from(element.querySelectorAll('.flow-node'))
          return (
            bounds.height > 250 &&
            nodes.length > 0 &&
            nodes.every((node) => {
              const box = node.getBoundingClientRect()
              return (
                box.left >= bounds.left &&
                box.top >= bounds.top &&
                box.right <= bounds.right &&
                box.bottom <= bounds.bottom
              )
            })
          )
        }),
      )
      .toBe(true)
  })
}

for (const width of [1140, 390]) {
  test(
    'every maximised demo uses the directory title and the same two rows at ' +
      width,
    async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height: 780 })
      await page.goto('/')
      const cards = page.locator('.land-feature-card[data-feature]')
      await expect(cards).toHaveCount(92)
      const frame = page.locator('dialog[open] .ff-demo-frame')
      for (const card of await cards.all()) {
        const title = await card.locator('.land-card-trigger').innerText()
        await card.locator('.land-card-maximise').dispatchEvent('click')
        await expect(
          frame
            .getByRole('heading', { level: 2, name: title, exact: true })
            .first(),
        ).toBeVisible()
        await expect(frame.locator('.ff-demo-frame__description')).toHaveText(
          await card.locator('.land-card-head p').innerText(),
        )
        await expect(
          frame.locator('.land-maximised-canvas > :not(output)').first(),
        ).toBeAttached()
        const issues = await frame.evaluate((root) => {
          const rows = Array.from(root.children)
          const errors = rows
            .filter(
              (row) =>
                row.scrollWidth > row.clientWidth + 1 || row.clientHeight === 0,
            )
            .map((row) => row.className)
          for (const dot of root.querySelectorAll('button.ff-connector')) {
            const style = getComputedStyle(dot)
            if (dot.closest('.ff-theme')) continue
            if (
              style.width !== '8px' ||
              style.height !== '8px' ||
              style.borderRadius !== '50%' ||
              (dot.getAttribute('data-connected') === 'true' &&
                !dot.matches(':hover') &&
                style.opacity !== '0')
            )
              errors.push(dot.outerHTML.slice(0, 160))
          }
          const free = Array.from(
            root.querySelectorAll(
              'button.ff-connector[data-connected="false"]',
            ),
            (dot) => dot.getBoundingClientRect(),
          ).filter((box) => box.width)
          for (const path of root.querySelectorAll<SVGPathElement>(
            '.freeflow__edge-path',
          )) {
            const transform = path.getScreenCTM()
            if (!transform) continue
            for (const length of [0, path.getTotalLength()]) {
              const point = path
                .getPointAtLength(length)
                .matrixTransform(transform)
              if (
                free.some(
                  (box) =>
                    Math.hypot(
                      box.x + box.width / 2 - point.x,
                      box.y + box.height / 2 - point.y,
                    ) <
                    box.width / 2,
                )
              )
                errors.push('Visible connector covers an edge endpoint')
            }
          }
          return errors
        })
        expect(issues, title).toEqual([])
        await frame.locator('.land-maximised-close').click()
      }
    },
  )
}
