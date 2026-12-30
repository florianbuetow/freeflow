import { expect, test } from '@playwright/test'

const graphNode = (page: import('@playwright/test').Page, id: string) =>
  page.locator(`[data-canvas-node="${id}"]`)

async function position(page: import('@playwright/test').Page, id: string) {
  const node = graphNode(page, id)
  return {
    x: Number.parseFloat(
      (await node.getAttribute('style'))?.match(/left: ([\d.-]+)/)?.[1] ?? '',
    ),
    y: Number.parseFloat(
      (await node.getAttribute('style'))?.match(/top: ([\d.-]+)/)?.[1] ?? '',
    ),
  }
}

async function dragNode(
  page: import('@playwright/test').Page,
  id: string,
  dx: number,
  dy: number,
) {
  const box = await graphNode(page, id).boundingBox()
  if (!box) throw new Error(`Node ${id} is not visible`)
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 6 })
  await page.mouse.up()
}

async function expectPosition(
  page: import('@playwright/test').Page,
  id: string,
  expected: { x: number; y: number },
) {
  await expect.poll(() => position(page, id)).toEqual(expected)
}

test('merges same-node fields across two contexts and recovers queued offline edits', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const room = crypto.randomUUID()
  const firstContext = await browser.newContext()
  const secondContext = await browser.newContext()
  try {
    const first = await firstContext.newPage()
    const second = await secondContext.newPage()
    await Promise.all([
      first.goto(`/rooms/native/${room}`),
      second.goto(`/rooms/native/${room}`),
    ])
    await Promise.all([
      expect(first.getByText('Live', { exact: true })).toBeVisible(),
      expect(second.getByText('Live', { exact: true })).toBeVisible(),
    ])

    await dragNode(first, 'idea', 40, 0)
    await dragNode(second, 'research', 0, 50)
    const idea = await position(first, 'idea')
    const research = await position(second, 'research')
    await Promise.all([
      expectPosition(second, 'idea', idea),
      expectPosition(first, 'research', research),
    ])

    await secondContext.setOffline(true)
    await dragNode(second, 'idea', 70, 20)
    const queued = await position(second, 'idea')
    await expect(
      second.getByText('Reconnecting', { exact: true }),
    ).toBeVisible()
    await dragNode(first, 'research', 30, 30)
    const concurrent = await position(first, 'research')

    await secondContext.setOffline(false)
    await expect(second.getByText('Live', { exact: true })).toBeVisible({
      timeout: 35_000,
    })
    await Promise.all([
      expectPosition(first, 'idea', queued),
      expectPosition(second, 'research', concurrent),
    ])
  } finally {
    await Promise.all([firstContext.close(), secondContext.close()])
  }
})

test('resolves concurrent offline same-field edits independently of reconnect order', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const room = crypto.randomUUID()
  const firstContext = await browser.newContext()
  const secondContext = await browser.newContext()
  try {
    const first = await firstContext.newPage()
    const second = await secondContext.newPage()
    await Promise.all([
      first.goto(`/rooms/native/${room}`),
      second.goto(`/rooms/native/${room}`),
    ])
    for (const page of [first, second])
      await expect(page.getByText('Live', { exact: true })).toBeVisible()
    await Promise.all([
      firstContext.setOffline(true),
      secondContext.setOffline(true),
    ])
    await dragNode(first, 'idea', 40, 0)
    await dragNode(second, 'idea', 90, 0)
    const firstCandidate = await position(first, 'idea')
    const secondCandidate = await position(second, 'idea')
    await firstContext.setOffline(false)
    await expect(first.getByText('Live', { exact: true })).toBeVisible({
      timeout: 35_000,
    })
    await secondContext.setOffline(false)
    await expect(second.getByText('Live', { exact: true })).toBeVisible({
      timeout: 35_000,
    })
    await expect
      .poll(
        async () =>
          JSON.stringify(await position(first, 'idea')) ===
          JSON.stringify(await position(second, 'idea')),
      )
      .toBe(true)
    const firstWinner = await position(first, 'idea')
    await Promise.all([
      firstContext.setOffline(true),
      secondContext.setOffline(true),
    ])
    await dragNode(first, 'research', 40, 0)
    await dragNode(second, 'research', 90, 0)
    const firstReverse = await position(first, 'research')
    const secondReverse = await position(second, 'research')
    await secondContext.setOffline(false)
    await expect(second.getByText('Live', { exact: true })).toBeVisible({
      timeout: 35_000,
    })
    await firstContext.setOffline(false)
    await expect(first.getByText('Live', { exact: true })).toBeVisible({
      timeout: 35_000,
    })
    const expected =
      JSON.stringify(firstWinner) === JSON.stringify(firstCandidate)
        ? firstReverse
        : JSON.stringify(firstWinner) === JSON.stringify(secondCandidate)
          ? secondReverse
          : (() => {
              throw new Error('First conflict resolved to an unknown position')
            })()
    await Promise.all([
      expectPosition(first, 'research', expected),
      expectPosition(second, 'research', expected),
    ])
  } finally {
    await Promise.all([firstContext.close(), secondContext.close()])
  }
})
