import { expect, test } from '@playwright/test'
import { openTemplateFixture } from './fixtures/templateFixture'

test('Tree preserves collapse state, adds children, and restores its original branches', async ({
  page,
}) => {
  await page.goto('/examples?example=expand-collapse')
  await expect(
    page.getByRole('heading', { name: 'Collapsible Tree Branches' }),
  ).toBeVisible()
  const collapse = page.getByRole('button', { name: 'Fold branch' }).first()
  await collapse.click()
  await expect(page.getByRole('button', { name: 'Open branch' })).toBeVisible()
  await page.getByRole('button', { name: 'Reset tree' }).click()
  await expect(
    page.getByRole('button', { name: 'Fold branch' }),
  ).not.toHaveCount(0)
  await page.getByRole('button', { name: 'Add child' }).first().click()
  await expect(page.getByRole('button', { name: 'Add child' })).toHaveCount(7)
})

test('Auto layout, force, and freeform edge perform real actions', async ({
  page,
}) => {
  await page.goto('/examples?example=auto-layout')
  await page.getByLabel('algorithm').selectOption('elk')
  await page.getByLabel('direction').selectOption('top-to-bottom')
  await page.getByRole('button', { name: 'Apply layout' }).click()
  await expect(
    page.getByRole('region', { name: 'Workflow canvas' }),
  ).toBeVisible()

  await page.goto('/examples?example=force-layout')
  await page.getByRole('button', { name: 'Resume simulation' }).click()
  await expect(
    page.getByRole('button', { name: 'Pause simulation' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Pause simulation' }).click()

  await page.goto('/examples?example=editable-edge')
  await page
    .getByRole('button', { name: 'Connect to Build' })
    .scrollIntoViewIfNeeded()
  const source = await page
      .getByRole('button', { name: 'Connect from Start' })
      .boundingBox(),
    target = await page
      .getByRole('button', { name: 'Connect to Build' })
      .boundingBox()
  if (!source || !target) throw new Error('Freeform handles must be visible')
  const sx = source.x + source.width / 2,
    sy = source.y + source.height / 2,
    tx = target.x + target.width / 2,
    ty = target.y + target.height / 2
  await page.mouse.move(sx, sy)
  await page.keyboard.down('Space')
  await page.mouse.down()
  await page.mouse.move((sx + tx) / 2, sy + 40, { steps: 6 })
  await page.mouse.move(tx, ty, { steps: 8 })
  await page.mouse.up()
  await page.keyboard.up('Space')
  await expect(page.getByText('5 connections', { exact: true })).toBeVisible()
  expect(
    await page
      .locator('#playground .freeflow__edge-path')
      .last()
      .getAttribute('d'),
  ).toMatch(/L.*L.*L/)
})

test('server image updates after moving a node and downloads valid images', async ({
  page,
}) => {
  await page.goto('/examples?example=server-image')
  const image = page.getByAltText('Server-rendered graph')
  await expect(image).toBeVisible({ timeout: 30_000 })
  const initial = await image.getAttribute('src')
  const node = page.getByRole('button', { name: 'Select Start node' })
  await node.scrollIntoViewIfNeeded()
  const box = await node.boundingBox()
  if (!box) throw new Error('Expected the Start node')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(
    box.x + box.width / 2 + 40,
    box.y + box.height / 2 + 24,
    { steps: 12 },
  )
  await page.mouse.up()
  await expect(image).not.toHaveAttribute('src', initial ?? '', {
    timeout: 30_000,
  })
  await expect(
    page.getByRole('link', { name: 'Download SVG' }),
  ).toHaveAttribute('href', /^data:image\/svg\+xml;charset=utf-8,%3Csvg/)
  const png = page.getByRole('link', { name: 'Download PNG' })
  await expect(png).toHaveAttribute('href', /^data:image\/png;base64,iVBOR/)
  const download = page.waitForEvent('download')
  await png.click()
  expect((await download).suggestedFilename()).toBe('graph.png')
})

test('workflow templates expose the node tools and settings behavior', async ({
  page,
}) => {
  const closeWorkflow = await openTemplateFixture(page, 'workflow')
  try {
    await expect(
      page.getByRole('heading', { name: 'Workflow editor' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Auto layout' }).click()
    await page.getByRole('button', { name: 'Close settings' }).click()
  } finally {
    await closeWorkflow()
  }

  const closeAi = await openTemplateFixture(page, 'ai')
  try {
    await page
      .getByRole('dialog', { name: 'Provider setup' })
      .getByRole('button', { name: 'Close', exact: true })
      .click()
    await expect(
      page.getByRole('heading', { name: 'AI workflow editor' }),
    ).toBeVisible()
    for (const name of [
      'Text Input',
      'Generate Text',
      'Generate Image',
      'Workflow Trigger',
    ])
      await expect(
        page.getByRole('button', { name, exact: true }),
      ).toBeVisible()
    await page.getByLabel('Image model').selectOption('dall-e-3')
    await expect(page.getByLabel('Image size')).toHaveValue('1024x1024')
    await expect(page.getByLabel('Image size').getByRole('option')).toHaveText([
      '1024x1024',
      '1024x1792',
      '1792x1024',
    ])
  } finally {
    await closeAi()
  }
})
test('downloads an independent source project for a graph example', async ({
  page,
}) => {
  await page.goto('/examples?example=expand-collapse')
  const link = page.getByRole('link', { name: 'Download project' }),
    href = await link.getAttribute('href')
  expect(href).toBe('/downloads/freeflow-expand-collapse.zip')
  const response = await page.request.get(href!)
  expect(response.status()).toBe(200)
  const archive = await response.body()
  expect(archive.readUInt32LE(0)).toBe(0x04034b50)
  expect(archive.includes(Buffer.from('LICENSE'))).toBe(true)
  expect(archive.includes(Buffer.from('layout-sources.txt'))).toBe(true)
  expect(archive.includes(Buffer.from('src/main.tsx'))).toBe(true)
  expect(archive.includes(Buffer.from('package.json'))).toBe(true)
})
test('passes generated text into image generation and displays the returned image', async ({
  page,
}) => {
  const requests: { path: string; body: Record<string, unknown> }[] = []
  await page.route('https://api.openai.com/v1/**', async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname
    expect(request.headers().authorization).toBe('Bearer local-test-key')
    requests.push({ path, body: request.postDataJSON() })
    await route.fulfill({
      json: path.endsWith('chat/completions')
        ? { choices: [{ message: { content: 'Aurora over a dome' } }] }
        : {
            data: [
              {
                b64_json:
                  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADAQMAAACOOjyFAAAABlBMVEUXIDPX9pSlqcF0AAAADklEQVQI12NgYEhgYAAAASYAYTbDZMEAAAAASUVORK5CYII=',
              },
            ],
          },
    })
  })
  const close = await openTemplateFixture(page, 'ai')
  try {
    await page.getByRole('button', { name: 'Open Settings' }).click()
    await page.getByLabel('API key', { exact: true }).fill('local-test-key')
    await page.getByRole('button', { name: 'Close settings' }).click()
    await page
      .getByRole('combobox', { name: 'Text model', exact: true })
      .selectOption('gpt-4.1-mini')
    await page
      .getByRole('button', { name: 'Run workflow', exact: true })
      .click()
    await expect(
      page.getByText('Workflow completed', { exact: true }),
    ).toBeVisible()
    await expect(page.getByAltText('Generated workflow result')).toBeVisible()
    expect(requests.map((r) => r.path)).toEqual([
      '/v1/chat/completions',
      '/v1/images/generations',
    ])
    expect(requests[0].body.model).toBe('gpt-4.1-mini')
    expect(requests[1].body.prompt).toBe('Aurora over a dome')
  } finally {
    await close()
  }
})
