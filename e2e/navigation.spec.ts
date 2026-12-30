import { expect, test } from '@playwright/test'

test('distributes both templates as Next.js projects and Tailwind as buildable source', async ({
  request,
}) => {
  for (const name of ['workflow', 'ai', 'tailwind']) {
    const response = await request.get(`/downloads/freeflow-${name}.zip`)
    expect(response.ok(), name).toBe(true)
    const archive = await response.body()
    const files =
      name === 'tailwind'
        ? ['src/tailwind.css', 'vite.config.ts']
        : [
            'app/layout.tsx',
            'app/page.tsx',
            'components.json',
            'postcss.config.mjs',
          ]
    for (const file of files)
      expect(
        archive.includes(Buffer.from(file)),
        `${name} contains ${file}`,
      ).toBe(true)
  }
})
