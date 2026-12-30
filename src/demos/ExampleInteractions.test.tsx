import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import Gallery from '../examples/Gallery'

const originalUrl = window.location.href
afterEach(() => window.history.replaceState({}, '', originalUrl))

it('uses the pointer in graph coordinates when pasting with a keyboard shortcut', async () => {
  const { container } = render(<Gallery initialExample="copy-paste" />)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Select Start node' }))
  await user.click(screen.getByRole('button', { name: /Copy$/ }))
  const pane = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  fireEvent.mouseMove(pane, { clientX: 230, clientY: 210 })
  fireEvent.keyDown(pane, { key: 'v', ctrlKey: true })
  expect(container.querySelector('[data-canvas-node="start-1"]')).toHaveStyle({
    left: '130px',
    top: '130px',
  })
})

it('reports the layout engine selected in the demo controls', async () => {
  render(<Gallery initialExample="auto-layout" />)
  fireEvent.change(screen.getByLabelText('algorithm'), {
    target: { value: 'hierarchy' },
  })
  expect(
    await screen.findByText('Arranged with D3 Hierarchy'),
  ).toBeInTheDocument()
})

it('snaps a resized node to a nearby alignment line and clears the guide on release', async () => {
  const { container } = render(<Gallery initialExample="helper-lines" />)
  const user = userEvent.setup()
  const node = screen.getByRole('group', { name: 'Release brief node' })
  const pane = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  expect(container.querySelectorAll('[data-canvas-node]')).toHaveLength(7)
  await user.click(
    screen.getByRole('button', { name: 'Select Release brief node' }),
  )
  fireEvent.pointerDown(
    screen.getByRole('button', { name: 'Resize Release brief' }),
    {
      clientX: 340,
      clientY: 270,
      pointerId: 1,
    },
  )
  fireEvent.pointerMove(pane, { clientX: 539, clientY: 281, pointerId: 1 })
  expect(node).toHaveStyle({ width: '400px' })
  expect(
    container.querySelector('.graph-resize-guide.flow-guide--vertical'),
  ).toHaveStyle({ left: '540px' })
  fireEvent.pointerUp(pane, { clientX: 539, clientY: 281, pointerId: 1 })
  expect(container.querySelector('.graph-resize-guide')).toBeNull()
  expect(node).toHaveStyle({ width: '400px' })
})

it('shows five layout animation nodes and their minimap', async () => {
  const { container } = render(
    <Gallery initialExample="node-position-animation" />,
  )
  expect(container.querySelectorAll('[data-canvas-node]')).toHaveLength(5)
  expect(container.querySelector('.flow-minimap')).toBeInTheDocument()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Next arrangement' }))
  expect(
    screen.getByRole('button', { name: 'Select Captions node' }),
  ).toBeVisible()
})

it('provides separate freehand drawing and selection controls', async () => {
  render(<Gallery initialExample="freehand-draw" />)
  const user = userEvent.setup()
  const draw = screen.getByRole('button', { name: 'Drawing Mode' })
  const select = screen.getByRole('button', { name: 'Selection Mode' })
  expect(draw).toHaveAttribute('aria-pressed', 'true')
  await user.click(select)
  expect(screen.queryByLabelText('draw surface')).toBeNull()
  await user.click(draw)
  expect(screen.getByLabelText('draw surface')).toBeInTheDocument()
})
