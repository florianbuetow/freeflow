import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import Gallery from '../examples/Gallery'
import Demos from './Demos'

it('inserts an edge point from the keyboard and keeps it available for dragging', async () => {
  const user = userEvent.setup()
  const { container } = render(<Gallery initialExample="editable-edge" />)

  const insert = screen.getByRole('button', { name: 'Insert control point 2' })
  insert.focus()
  await user.keyboard('{Enter}')

  expect(
    screen.getAllByRole('button', { name: /Insert control point/ }),
  ).toHaveLength(4)
  const path = container.querySelector('.freeflow__edge-path')
  const controls = container.querySelectorAll('.flow-edge__control')
  expect(path).toHaveAttribute('d', expect.stringContaining('L 220 152'))
  expect(controls).toHaveLength(3)

  const surface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  fireEvent.pointerDown(controls[1], { pointerId: 1, button: 0 })
  fireEvent.pointerMove(surface, { pointerId: 1, clientX: 260, clientY: 210 })
  fireEvent.pointerUp(surface, { pointerId: 1, clientX: 260, clientY: 210 })

  expect(path).not.toHaveAttribute('d', expect.stringContaining('L 220 152'))
  expect(container.querySelectorAll('.flow-edge__control')).toHaveLength(3)
})

it('removes just the chosen point and keeps whole-edge deletion on the canvas', async () => {
  const user = userEvent.setup()
  const { container } = render(<Gallery initialExample="editable-edge" />)

  const chooser = screen.getByRole('combobox', { name: 'Control point' })
  await user.selectOptions(
    chooser,
    screen.getByRole('option', { name: 'Point 2' }),
  )
  chooser.focus()
  await user.keyboard('{Delete}')

  const path = container.querySelector('.freeflow__edge-path')
  expect(path).toHaveAttribute('d', expect.stringContaining('L 210 190'))
  expect(path).not.toHaveAttribute('d', expect.stringContaining('L 230 114'))
  expect(screen.getByText('4 connections')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Remove point' }))
  expect(screen.queryByRole('combobox', { name: 'Control point' })).toBeNull()
  expect(container.querySelectorAll('.flow-edge__control')).toHaveLength(0)
  expect(screen.getByText('4 connections')).toBeInTheDocument()

  screen.getByRole('button', { name: 'Canvas interaction surface' }).focus()
  await user.keyboard('{Delete}')
  expect(screen.getByText('3 connections')).toBeInTheDocument()
})

it('switches among four interpolation modes while preserving editable vertices', async () => {
  const user = userEvent.setup()
  const { container } = render(<Demos standaloneExample="editable-edge" />)
  const routing = screen.getByRole('combobox', { name: 'Edge routing' })
  const path = container.querySelector('.freeflow__edge-path')
  const hit = container.querySelector('.freeflow__edge-interaction')
  const paths = new Set<string>()
  for (const [mode, command] of [
    ['Linear', / L /],
    ['Step', / L /],
    ['Catmull-Rom', / C /],
    ['Bezier Catmull-Rom', / C /],
  ] as const) {
    await user.selectOptions(
      routing,
      screen.getByRole('option', { name: mode }),
    )
    const shape = path?.getAttribute('d')
    if (!shape) throw new Error('Missing editable edge path')
    expect(shape).toMatch(command)
    expect(hit).toHaveAttribute('d', shape)
    expect(
      screen.getAllByRole('button', { name: /Insert control point/ }),
    ).toHaveLength(3)
    paths.add(shape)
  }
  expect(paths.size).toBe(4)
})
