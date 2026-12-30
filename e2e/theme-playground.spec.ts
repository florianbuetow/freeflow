import { expect, test } from '@playwright/test'

test('Theme Playground switches across all 9 pluggable themes with exact structural styles', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/examples?example=theme-playground')

  const playground = page.locator('.ff-theme-playground')
  await expect(playground).toBeVisible()
  await expect(playground).toHaveAttribute('data-active-theme', 'flowchart')

  // Flowchart: tinted card and 10px smoothstep curves
  await expect(
    playground.locator('.freeflow__edge-path').first(),
  ).toHaveAttribute('d', /Q /)

  // Builder: dark footer (#0e0e12) and 11px handles
  await playground.getByRole('button', { name: 'Builder' }).click()
  await expect(playground).toHaveAttribute('data-active-theme', 'builder')
  await expect(playground.locator('.ff-themed-card__foot').first()).toHaveCSS(
    'background-color',
    'rgb(14, 14, 18)',
  )
  await expect(playground.locator('.freeflow__handle').first()).toHaveCSS(
    'width',
    '11px',
  )

  // Sage: dark forest trigger card (#1c2820) with white text, 6px handles, dashed edges without arrowheads
  await playground.getByRole('button', { name: 'Sage' }).click()
  await expect(playground).toHaveAttribute('data-active-theme', 'sage')
  await expect(
    playground
      .locator('.ff-themed-node[data-kind="trigger"] .ff-themed-card')
      .first(),
  ).toHaveCSS('background-color', 'rgb(28, 40, 32)')
  await expect(playground.locator('.freeflow__handle').first()).toHaveCSS(
    'width',
    '6px',
  )
  await expect(
    playground.locator('.freeflow__edge-path').first(),
  ).not.toHaveAttribute('marker-end', /.+/)

  // Violet glass: dark scheme, backdrop blur on cards
  await playground.getByRole('button', { name: 'Violet glass' }).click()
  await expect(playground).toHaveAttribute('data-active-theme', 'violet')
  await expect(playground.locator('.freeflow')).toHaveAttribute(
    'data-ff-theme-scheme',
    'dark',
  )
  await expect(playground.locator('.ff-themed-card').first()).toHaveCSS(
    'backdrop-filter',
    /blur\(8px\)/,
  )

  // Charcoal: dedicated dark header band (#2a2a2e) and uppercase titles
  await playground.getByRole('button', { name: 'Charcoal' }).click()
  await expect(playground).toHaveAttribute('data-active-theme', 'charcoal')
  await expect(playground.locator('.ff-themed-card__head').first()).toHaveCSS(
    'background-color',
    'rgb(42, 42, 46)',
  )
  await expect(playground.locator('.ff-themed-card__title').first()).toHaveCSS(
    'text-transform',
    'uppercase',
  )

  // Paper: warm off-white canvas (#f6f5f2)
  await playground.getByRole('button', { name: 'Paper' }).click()
  await expect(playground).toHaveAttribute('data-active-theme', 'paper')
  await expect(playground.locator('.flow-canvas')).toHaveCSS(
    'background-color',
    'rgb(246, 245, 242)',
  )

  // Blueprint: uppercase mono titles and 3px card radius
  await playground.getByRole('button', { name: 'Blueprint' }).click()
  await expect(playground).toHaveAttribute('data-active-theme', 'blueprint')
  await expect(playground.locator('.ff-themed-card').first()).toHaveCSS(
    'border-radius',
    '3px',
  )
  await expect(playground.locator('.ff-themed-card__title').first()).toHaveCSS(
    'text-transform',
    'uppercase',
  )

  // Brutalist: 0px radius, hard offset shadow, 0px smoothstep corners (no Q curves)
  await playground.getByRole('button', { name: 'Brutalist' }).click()
  await expect(playground).toHaveAttribute('data-active-theme', 'brutal')
  await expect(playground.locator('.ff-themed-card').first()).toHaveCSS(
    'border-radius',
    '0px',
  )
  await expect(
    playground.locator('.freeflow__edge-path').first(),
  ).not.toHaveAttribute('d', /Q /)

  // Swiss: 5px top accent border, 0px radius, 0px smoothstep corners
  await playground.getByRole('button', { name: 'Swiss' }).click()
  await expect(playground).toHaveAttribute('data-active-theme', 'swiss')
  await expect(playground.locator('.ff-themed-card').first()).toHaveCSS(
    'border-top-width',
    '5px',
  )
  await expect(
    playground.locator('.freeflow__edge-path').first(),
  ).not.toHaveAttribute('d', /Q /)

  // Controls: edge style, animation, and minimap toggle
  await playground.getByLabel('Edge style').selectOption('straight')
  await playground.getByRole('checkbox', { name: 'Minimap' }).uncheck()
  await expect(playground.locator('.freeflow__minimap')).toHaveCount(0)
})
