import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { expect, it } from 'vitest'
import { DynamicLayoutDemo } from './DynamicLayoutDemo'

it('promotes a placeholder in place and inserts between real steps', () => {
  render(<DynamicLayoutDemo />)

  const placeholder = screen.getByRole('group', {
    name: 'Placeholder after Start node',
  })
  expect(screen.queryByRole('button', { name: /Insert step/ })).toBeNull()
  fireEvent.click(
    within(placeholder).getByRole('button', {
      name: 'Convert placeholder after start to a step',
    }),
  )

  expect(screen.getByRole('group', { name: 'Step 2 node' })).toBe(placeholder)
  expect(
    screen.getByRole('button', {
      name: 'Convert placeholder after step 2 to a step',
    }),
  ).toBeInTheDocument()

  fireEvent.click(
    screen.getByRole('button', {
      name: 'Insert step between Start and Step 2',
    }),
  )
  expect(
    screen.getByRole('button', {
      name: 'Insert step between Start and Step 3',
    }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('button', {
      name: 'Insert step between Step 3 and Step 2',
    }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', {
      name: 'Insert step between Start and Step 2',
    }),
  ).toBeNull()
})

it('adds siblings from a step and relayouts each leaf and its placeholder', async () => {
  render(<DynamicLayoutDemo />)
  const addChild = within(
    screen.getByRole('group', { name: 'Start node' }),
  ).getByRole('button', { name: 'Start, Add child' })

  fireEvent.click(addChild)
  expect(
    screen.queryByRole('group', { name: 'Placeholder after Start node' }),
  ).toBeNull()
  fireEvent.click(addChild)

  const first = screen.getByRole('group', { name: 'Step 2 node' })
  const second = screen.getByRole('group', { name: 'Step 3 node' })
  const firstPlaceholder = screen.getByRole('group', {
    name: 'Placeholder after Step 2 node',
  })
  const secondPlaceholder = screen.getByRole('group', {
    name: 'Placeholder after Step 3 node',
  })
  await waitFor(() => {
    const position = (element: HTMLElement) => ({
      left: element.style.left,
      top: element.style.top,
    })
    expect(position(first).top).toBe(position(second).top)
    expect(position(first).left).not.toBe(position(second).left)
    expect(position(first).left).toBe(position(firstPlaceholder).left)
    expect(position(second).left).toBe(position(secondPlaceholder).left)
    expect(parseFloat(position(firstPlaceholder).top)).toBeGreaterThan(
      parseFloat(position(first).top),
    )
  })
})
