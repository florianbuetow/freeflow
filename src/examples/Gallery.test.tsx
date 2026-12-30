import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import Gallery from './Gallery'
import Examples from './Examples'
import Showcase from '../ui-showcase/Showcase'
import { demoDownloads, exampleDownloads } from '../export/downloadCatalog'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('renders every project once in a single searchable catalog', () => {
  render(<Gallery embedded initialExample="shapes" />)
  const menu = screen.getByRole('navigation', { name: 'Examples' })
  expect(menu.querySelectorAll('button')).toHaveLength(
    exampleDownloads.length + demoDownloads.length,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Guide' }))
  expect(screen.getByText('src/demos/ShapesDemo.tsx')).toBeVisible()
  fireEvent.change(screen.getByRole('textbox', { name: 'Find an example' }), {
    target: { value: 'reactive data' },
  })
  fireEvent.click(
    screen.getByRole('button', { name: /Reactive Data Pipeline/ }),
  )
  expect(screen.getByRole('button', { name: 'Preview' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Guide' }))
  expect(screen.getByText('src/examples/projects.tsx')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Example directory' }))
  fireEvent.click(screen.getByRole('button', { name: 'Interactive demos' }))
  expect(
    screen.getByRole('link', { name: 'Download project' }),
  ).toHaveAttribute('href', '/downloads/freeflow-computing.zip')
})

it('requests source directly and reports a failed archive without losing the demo', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 404 }))
  vi.stubGlobal('fetch', fetch)
  render(<Gallery initialExample="tailwind" />)
  fireEvent.click(screen.getByRole('button', { name: 'Code' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
  expect(fetch.mock.calls[0][0]).toBe('/downloads/freeflow-tailwind.zip')
  fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
  expect(screen.getByRole('button', { name: 'Preview' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

it('renders an independent project with and without a page landmark', () => {
  const { rerender } = render(<Examples standaloneExample="computing" />)
  expect(screen.getByRole('main')).toBeVisible()
  rerender(<Examples embedded standaloneExample="database" />)
  expect(screen.queryByRole('main')).toBeNull()
  expect(
    screen.getByRole('heading', { name: 'Schema Table Nodes' }),
  ).toBeVisible()
})

it('shows download failures in the gallery and allows a direct retry', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response('zip'))
  vi.stubGlobal('fetch', fetch)
  const objectUrl = vi
    .spyOn(URL, 'createObjectURL')
    .mockReturnValue('blob:download')
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => undefined)
  render(<Showcase initial={{ demo: 'examples', example: 'shapes' }} />)
  const link = await screen.findByRole('link', { name: 'Download project' })
  fireEvent.click(link)
  expect(
    await screen.findByText('Project download failed (503).'),
  ).toBeVisible()
  fireEvent.click(link)
  await vi.waitFor(() => expect(objectUrl).toHaveBeenCalledOnce())
  expect(screen.queryByText('Project download failed (503).')).toBeNull()
  expect(click).toHaveBeenCalledOnce()
  expect(fetch).toHaveBeenCalledTimes(2)
})
