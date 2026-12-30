import { expect, test } from '@playwright/test'
test('connects by tapping handles and zooms using a two-finger pinch', async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 430, height: 900 },
  })
  try {
    const page = await context.newPage()
    await page.goto('/examples?example=touch')
    await page
      .getByRole('button', { name: 'Connect from Source', exact: true })
      .tap()
    await page
      .getByRole('button', { name: 'Connect to Destination', exact: true })
      .tap()
    await expect(page.getByText('1 connection', { exact: true })).toBeVisible()
    await page.goto('/examples/feature-overview')
    const canvas = await page
      .getByRole('region', { name: 'Workflow canvas' })
      .boundingBox()
    if (!canvas) throw new Error('Expected the workflow canvas')
    const zoom = page.getByLabel('Zoom level'),
      initial = parseFloat(await zoom.innerText())
    const session = await context.newCDPSession(page),
      x = canvas.x + canvas.width / 2,
      y = canvas.y + 55
    const fingers = (span: number) => [
      { id: 1, x: x - span, y },
      { id: 2, x: x + span, y },
    ]
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: fingers(25),
    })
    for (const span of [30, 40, 50, 60])
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: fingers(span),
      })
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(async () => parseFloat(await zoom.innerText()))
      .toBeGreaterThan(initial)
  } finally {
    await context.close()
  }
})
