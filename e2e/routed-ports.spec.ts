import { expect, test } from '@playwright/test'

for (const viewport of [
  { width: 1425, height: 900 },
  { width: 390, height: 844 },
]) {
  test(
    'routed endpoints meet the displayed ports at width ' + viewport.width,
    async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/examples?example=edge-routing')
      const demo = page.getByRole('region', { name: 'Edge routing demo' })
      await expect(demo).toHaveAttribute('data-routing', 'libavoid')
      const errors = await demo.evaluate((root) => {
        const paths = root.querySelectorAll<SVGPathElement>(
          '.freeflow__edge .freeflow__edge-path',
        )
        if (paths.length !== 8)
          throw new Error('Expected all eight routed edges')
        return Array.from(paths).flatMap((path) => {
          const id = path.closest('.freeflow__edge')!.getAttribute('data-id')!
          return id.split('->').map((endpoint, index) => {
            const [node, port] = endpoint.split(':')
            const handle = root.querySelector(
              '[data-node-id="' + node + '"][data-handle-id="' + port + '"]',
            )!
            const rect = handle.getBoundingClientRect()
            const point = path
              .getPointAtLength(index ? path.getTotalLength() : 0)
              .matrixTransform(path.getScreenCTM()!)
            return Math.hypot(
              rect.left + rect.width / 2 - point.x,
              rect.top + rect.height / 2 - point.y,
            )
          })
        })
      })
      expect(Math.max(...errors)).toBeLessThan(2)
      const labels = demo.getByText(
        /^(Webhook Intake|Policy Check|Payload Cleanup|Audit Archive|Release Queue|Operations Inbox)$/,
        { exact: true },
      )
      await expect(labels).toHaveCount(6)
      for (const label of await labels.all()) {
        expect(
          await label.evaluate((el) => {
            const range = document.createRange()
            range.selectNodeContents(el)
            return range.getClientRects().length
          }),
        ).toBe(1)
      }
      const scene = demo.locator('.freeflow__viewport')
      const initial = await scene.getAttribute('style')
      await demo.getByRole('button', { name: 'Zoom in' }).click()
      await expect(scene).not.toHaveAttribute('style', initial!)
    },
  )
}

test('connected ports reveal a hollow ring only on direct hover', async ({
  page,
}) => {
  await page.goto('/examples?example=edge-routing')
  const demo = page.getByRole('region', { name: 'Edge routing demo' })
  await expect(demo).toHaveAttribute('data-routing', 'libavoid')
  const port = demo.locator(
    '[data-node-id="validator"][data-handle-id="request"]',
  )
  await demo.getByText('Policy Check', { exact: true }).hover()
  await expect(port).toHaveCSS('opacity', '0')
  await port.hover()
  await expect(port).toHaveCSS('opacity', '1')
  await expect(port).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await page.mouse.move(0, 0)
  await expect(port).toHaveCSS('opacity', '0')
})
