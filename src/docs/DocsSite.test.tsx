import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect } from 'vitest'
import DocsSite from './DocsSite'

it('opens a category with a scoped list and searches its descriptions', async () => {
  render(<DocsSite path="/docs/categories/connections-routing" />)
  expect(
    screen.getByRole('heading', { name: 'Connections & Routing', level: 1 }),
  ).toBeVisible()
  await userEvent.type(
    screen.getByLabelText('Search features'),
    'obstacle-aware routing',
  )
  expect(screen.getByRole('status')).toHaveTextContent('1 example')
  expect(
    screen.getByRole('link', { name: 'Obstacle-Aware Routing' }),
  ).toHaveAttribute('href', '/docs/features/example-edge-routing')
})
it('loads the reference from the actual public entry points', async () => {
  render(<DocsSite path="/docs/api" />)
  const search = await screen.findByLabelText(
    'Find an export',
    {},
    { timeout: 10000 },
  )
  await userEvent.type(search, 'DatabaseSchemaNode')
  expect(
    screen.getByText('DatabaseSchemaNode', { selector: 'summary' }),
  ).toHaveTextContent('freeflow/ui')
})

it('teaches a local review and links each capture to the full-size image', () => {
  render(<DocsSite path="/docs/flow-studio" />)
  expect(
    screen.getByRole('link', { name: 'Open Flow Studio' }),
  ).toHaveAttribute('href', '/flow-studio')
  expect(screen.getByText(/Approved 12 GPUs for eu-central-1/)).toBeVisible()
  const images = screen.getAllByRole('img')
  expect(images).toHaveLength(2)
  for (const image of images) {
    expect(image.closest('a')).toHaveAttribute(
      'href',
      image.getAttribute('src'),
    )
    expect(image.getAttribute('src')).toMatch(
      /^\/docs\/screenshots\/(review|completed)\.png$/,
    )
  }
})

it('links the illustrated example to the same runnable graph', () => {
  render(<DocsSite path="/docs/features/component-typed-ports" />)
  expect(screen.getByRole('img', { name: /Parsed JSON/i })).toBeVisible()
  expect(
    screen.getByRole('link', { name: /Open live example/ }),
  ).toHaveAttribute('href', '/canvas/component-typed-ports')
})

it('finds the Freeflow API by name without matching every package path', async () => {
  render(<DocsSite path="/docs/api" />)
  const search = await screen.findByLabelText('Find an export')
  await userEvent.type(search, 'Freeflow')
  for (const name of [
    'Freeflow',
    'FreeflowProvider',
    'FreeflowProps',
    'useFreeflow',
    'useFreeflowStoreApi',
  ]) {
    expect(screen.getByText(name, { selector: 'summary' })).toBeVisible()
  }
  expect(screen.queryByText('Background', { selector: 'summary' })).toBeNull()
  await userEvent.type(search, '/ui')
  expect(screen.getByText('BaseNode', { selector: 'summary' })).toBeVisible()
})

it('shows library installation and CLI instructions on Getting started', () => {
  render(<DocsSite path="/docs" />)
  expect(
    screen.getByRole('heading', { name: 'Install Freeflow', level: 2 }),
  ).toBeVisible()
  expect(
    screen.getByText(
      /npm install git\+https:\/\/github\.com\/florianbuetow\/freeflow\.git/,
    ),
  ).toBeVisible()
  expect(
    screen.getByText(/npx github:florianbuetow\/freeflow init my-app/),
  ).toBeVisible()
  expect(screen.getByText(/freeflow\/flow-studio/)).toBeVisible()
})
