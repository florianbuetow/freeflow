import { expect, test, type Locator, type Page } from '@playwright/test'

async function center(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Expected a visible graph element')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function startDrag(page: Page, locator: Locator) {
  const from = await center(locator)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  return from
}

test('edge drop uses the starting handle and graph coordinates after panning and zooming', async ({
  page,
}) => {
  await page.goto('/examples?example=edge-drop')
  const pane = page.locator('.flow-canvas')
  await pane.scrollIntoViewIfNeeded()
  const box = await pane.boundingBox()
  if (!box) throw new Error('Missing canvas')
  const source = page.getByRole('button', { name: 'Connect from Second node' })
  await expect(source).toBeVisible()
  const scene = pane.locator('.freeflow__viewport')
  const initial = await scene.getAttribute('style')
  if (!initial) throw new Error('Missing initial viewport')
  await page.mouse.move(box.x + 450, box.y + 250)
  await page.mouse.down()
  await page.mouse.move(box.x + 485, box.y + 274, { steps: 4 })
  await page.mouse.up()
  await expect(scene).not.toHaveAttribute('style', initial)
  const moved = await scene.getAttribute('style')
  await page.keyboard.down('Control')
  try {
    await page.mouse.wheel(0, 100)
  } finally {
    await page.keyboard.up('Control')
  }
  if (!moved) throw new Error('Missing panned viewport')
  await expect(scene).not.toHaveAttribute('style', moved)
  await startDrag(page, source)
  const drop = { x: box.x + 530, y: box.y + 385 }
  await page.mouse.move(drop.x, drop.y, { steps: 8 })
  await page.mouse.up()
  const created = page.locator('[data-canvas-node="drop-1"]')
  await expect(created).toBeVisible()
  const createdBox = await created.boundingBox()
  if (!createdBox) throw new Error('Created node is missing')
  expect(createdBox.x).toBeCloseTo(drop.x, 0)
  expect(createdBox.y).toBeCloseTo(drop.y, 0)
  await expect(
    page.locator('.freeflow__edge[data-id="edge-second-drop-1"]'),
  ).toHaveCount(1)
  await expect(
    page.locator(
      '.freeflow__edge[data-id="edge-second-drop-1"] .freeflow__edge-path',
    ),
  ).toHaveAttribute('d', /^M 490 122 /)
  const target = await center(
    page.getByRole('button', { name: 'Connect to Start here' }),
  )
  for (let attempt = 0; attempt < 2; attempt++) {
    await startDrag(page, source)
    await page.mouse.move(target.x, target.y, { steps: 8 })
    await page.mouse.up()
  }
  await expect(page.locator('[data-canvas-node]')).toHaveCount(3)
  await expect(page.locator('.freeflow__edge')).toHaveCount(2)
})

test('proximity edge previews cancel and valid drops commit once', async ({
  page,
}) => {
  await page.goto('/examples?example=proximity')
  const edges = page.locator('.freeflow__edge')
  await expect(edges).toHaveCount(0)
  await page.locator('.flow-canvas').scrollIntoViewIfNeeded()
  const beta = page.locator('[data-canvas-node="two"]')
  const alpha = await center(page.locator('[data-canvas-node="one"]'))
  const bounds = await beta.boundingBox()
  if (!bounds) throw new Error('Beta is missing')
  const near = { x: alpha.x + bounds.width * 0.6, y: alpha.y }

  const preview = page.locator('.proximity-candidate')
  const from = await startDrag(page, beta)
  await page.mouse.move(near.x, near.y, { steps: 8 })
  await expect(preview).toHaveCount(1)
  await page.mouse.move(from.x, from.y, { steps: 8 })
  await expect(preview).toHaveCount(0)
  await page.mouse.up()
  await expect(edges).toHaveCount(0)
  await startDrag(page, beta)
  await page.mouse.move(near.x, near.y, { steps: 8 })
  await expect(preview).toHaveCount(1)
  await page
    .locator('.flow-canvas__surface')
    .dispatchEvent('pointercancel', { bubbles: true, pointerId: 1 })
  await page.mouse.up()
  await expect(edges).toHaveCount(0)
  await startDrag(page, beta)
  await page.mouse.move(near.x + 5, near.y, { steps: 8 })
  await expect(preview).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)
  await page.mouse.up()
  await expect(edges).toHaveCount(0)
  await startDrag(page, beta)
  await page.mouse.move(from.x, from.y, { steps: 8 })
  await page.mouse.up()
  await startDrag(page, beta)
  await page.mouse.move(near.x, near.y, { steps: 8 })
  await page.mouse.up()
  await expect(edges).toHaveCount(1)
  const last = await startDrag(page, beta)
  await page.mouse.move(last.x - 8, last.y, { steps: 3 })
  await page.mouse.up()
  await expect(edges).toHaveCount(1)
})

test('system theme follows preference changes and explicit overrides take precedence', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/examples?example=dark')
  const mode = page.getByLabel('Color mode')
  const flow = page.locator('.freeflow')
  await mode.selectOption('system')
  await expect(flow).toHaveClass(/\blight\b/)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(flow).toHaveClass(/\bdark\b/)
  await mode.selectOption('light')
  await expect(flow).toHaveClass(/\blight\b/)
  await page.emulateMedia({ colorScheme: 'light' })
  await mode.selectOption('dark')
  await expect(flow).toHaveClass(/\bdark\b/)
})

for (const variant of ['Built-in animation', 'SVG motion', 'Node motion']) {
  test(
    variant + ' follows both endpoints and cleans up when the edge is removed',
    async ({ page }) => {
      await page.goto('/examples?example=data-edges')
      await page
        .getByLabel('Animation technique')
        .selectOption({ label: variant })
      await page.locator('.flow-canvas').scrollIntoViewIfNeeded()
      const edge = page.locator(
        '.flow-canvas__edges .freeflow__edge[data-id="animation"]',
      )
      const hit = edge.locator('.flow-edge__hit')
      const initial = await hit.getAttribute('d')
      for (const id of ['animation-start', 'animation-end']) {
        const previous = await hit.getAttribute('d')
        const from = await startDrag(
          page,
          page.locator(`[data-canvas-node="${id}"]`),
        )
        await page.mouse.move(from.x + 27, from.y + 38, { steps: 8 })
        await page.mouse.up()
        if (!previous) throw new Error('Initial edge path is missing')
        await expect(hit).not.toHaveAttribute('d', previous)
      }
      const moved = await hit.getAttribute('d')
      if (!moved || !initial) throw new Error('Animated path is missing')
      if (variant === 'SVG motion')
        await expect(edge.locator('animateMotion')).toHaveAttribute(
          'path',
          moved,
        )
      if (variant === 'Built-in animation')
        await expect(edge.locator('.freeflow__edge-path')).toHaveClass(
          /animated/,
        )
      if (variant === 'Node motion') {
        const follower = page.locator('.animation-follower')
        expect(
          await follower.evaluate((element) =>
            getComputedStyle(element).offsetPath.replace(/[\s,]/g, ''),
          ),
        ).toBe('path("' + moved.replace(/[\s,]/g, '') + '")')
        expect(
          await follower.evaluate(
            (element) => element.getAnimations()[0]?.playState,
          ),
        ).toBe('running')
      }
      const middle = await hit.evaluate((path: SVGPathElement) => {
        const matrix = path.getScreenCTM()
        if (!matrix) throw new Error('Missing edge transformation')
        const point = path
          .getPointAtLength(path.getTotalLength() / 2)
          .matrixTransform(matrix)
        return { x: point.x, y: point.y }
      })
      await page.mouse.click(middle.x, middle.y)
      await expect(edge).toHaveClass(/selected/)
      await page.keyboard.press('Backspace')
      await expect(edge).toHaveCount(0)
      await expect(page.locator('.animation-follower')).toHaveCount(0)
    },
  )
}

test('clipboard requires selected nodes and supports repeated paste and undo', async ({
  page,
}) => {
  await page.goto('/examples?example=copy-paste')
  const nodes = page.locator('[data-canvas-node]')
  const edges = page.locator('.flow-canvas__edges .freeflow__edge')
  const copy = page.getByRole('button', { name: 'Copy', exact: true })
  const cut = page.getByRole('button', { name: /Cut/ })
  const paste = page.getByRole('button', { name: 'Paste', exact: true })
  await expect(nodes).toHaveCount(4)
  await expect(edges).toHaveCount(4)
  await page.locator('.flow-canvas').scrollIntoViewIfNeeded()
  const hit = edges.first().locator('.freeflow__edge-interaction')
  const middle = await hit.evaluate((path: SVGPathElement) => {
    const matrix = path.getScreenCTM()
    if (!matrix) throw new Error('Missing edge transformation')
    const point = path
      .getPointAtLength(path.getTotalLength() / 2)
      .matrixTransform(matrix)
    return { x: point.x, y: point.y }
  })
  await page.mouse.click(middle.x, middle.y)
  await expect(edges.first()).toHaveClass(/selected/)
  await expect(copy).toBeDisabled()
  await expect(cut).toBeDisabled()
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+x')
  await page.keyboard.press('Control+v')
  await expect(nodes).toHaveCount(4)
  await expect(edges).toHaveCount(4)

  const start = await nodes.first().boundingBox()
  const review = await nodes.nth(1).boundingBox()
  if (!start || !review) throw new Error('Clipboard fixture nodes are missing')
  await page.keyboard.down('Shift')
  await page.mouse.move(start.x - 8, review.y - 8)
  await page.mouse.down()
  await page.mouse.move(
    review.x + review.width + 10,
    start.y + start.height + 8,
    { steps: 10 },
  )
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect(nodes.and(page.locator('.selected'))).toHaveCount(2)
  await expect(edges.and(page.locator('.selected'))).toHaveCount(1)
  await copy.click()
  await paste.click()
  await expect(nodes).toHaveCount(6)
  await expect(edges).toHaveCount(5)
  await paste.click()
  await expect(nodes).toHaveCount(8)
  await expect(edges).toHaveCount(6)
  const copyOne = nodes.and(page.locator('[data-canvas-node="start-1"]'))
  const copyTwo = nodes.and(page.locator('[data-canvas-node="start-2"]'))
  await expect(copyOne).toHaveCSS('left', '88px')
  await expect(copyTwo).toHaveCSS('left', '136px')
  await page.keyboard.press('Control+z')
  await expect(nodes).toHaveCount(6)
  await expect(edges).toHaveCount(5)

  await page.evaluate(() => {
    const field = document.createElement('input')
    field.setAttribute('aria-label', 'Clipboard test field')
    document.querySelector('.graph-demo__toolbar')?.append(field)
  })
  const field = page.getByRole('textbox', { name: 'Clipboard test field' })
  await field.fill('Text clipboard')
  await field.press('Control+a')
  await field.press('Control+x')
  await field.press('Control+v')
  await expect(nodes).toHaveCount(6)
  await expect(edges).toHaveCount(5)
})

test('duplicating an imported nested group remaps descendants, ports, and internal edges', async ({
  page,
}) => {
  const graph = {
    nodes: [
      {
        id: 'outer',
        type: 'group',
        position: { x: 70, y: 80 },
        width: 580,
        height: 330,
        data: { label: 'Outer' },
      },
      {
        id: 'inner',
        type: 'group',
        parentId: 'outer',
        position: { x: 20, y: 38 },
        width: 500,
        height: 255,
        data: { label: 'Inner' },
      },
      {
        id: 'alpha',
        parentId: 'inner',
        position: { x: 40, y: 70 },
        data: { label: 'Alpha' },
        handles: [
          { id: 'out', type: 'source', position: 'right', x: 150, y: 24 },
        ],
      },
      {
        id: 'beta',
        parentId: 'inner',
        position: { x: 280, y: 145 },
        data: { label: 'Beta' },
      },
      {
        id: 'outside',
        position: { x: 670, y: 280 },
        data: { label: 'Outside' },
      },
    ],
    edges: [
      { id: 'internal', source: 'alpha', sourceHandle: 'out', target: 'beta' },
      {
        id: 'crossing',
        source: 'alpha',
        sourceHandle: 'out',
        target: 'outside',
      },
    ],
  }
  await page.goto('/examples/save-restore')
  await page.locator('input[type=file]').setInputFiles({
    name: 'Nested.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(graph)),
  })
  const outer = page.locator('[data-canvas-node="outer"]')
  await outer.click({ position: { x: 12, y: 12 } })
  await expect(outer).toHaveClass(/selected/)
  await page.keyboard.press('Control+d')
  await expect(page.locator('[data-canvas-node="outer-1"]')).toHaveCount(1)
  await expect(page.locator('[data-canvas-node="outside-1"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Freeflow JSON', exact: true }).click()
  const stream = await (await pending).createReadStream()
  if (!stream) throw new Error('Expected downloaded graph')
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  const exported = JSON.parse(
    Buffer.concat(chunks).toString('utf8'),
  ) as typeof graph
  expect(exported.nodes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 'outer-1', position: { x: 102, y: 112 } }),
      expect.objectContaining({
        id: 'inner-1',
        parentId: 'outer-1',
        position: { x: 20, y: 38 },
      }),
      expect.objectContaining({
        id: 'alpha-1',
        parentId: 'inner-1',
        position: { x: 40, y: 70 },
      }),
      expect.objectContaining({
        id: 'beta-1',
        parentId: 'inner-1',
        position: { x: 280, y: 145 },
      }),
    ]),
  )
  expect(exported.edges).toHaveLength(3)
  expect(exported.edges).toContainEqual(
    expect.objectContaining({
      id: 'internal-1',
      source: 'alpha-1',
      sourceHandle: 'out',
      target: 'beta-1',
    }),
  )
})
