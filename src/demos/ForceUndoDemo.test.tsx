import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import Demos from './Demos'

const pane = () =>
  screen.getByRole('button', { name: 'Canvas interaction surface' })

it('adds an unconnected node on the pane and a connected child on a node click', () => {
  const { container } = render(<Demos standaloneExample="force-layout" />)
  const edges = () => container.querySelectorAll('.freeflow__edge-path')
  expect(screen.getAllByRole('group', { name: / node$/ })).toHaveLength(5)
  expect(edges()).toHaveLength(4)

  fireEvent.click(pane(), { clientX: 450, clientY: 310 })
  expect(screen.getByRole('group', { name: 'New node node' })).toBeVisible()
  expect(edges()).toHaveLength(4)

  const review = screen.getByText('Review')
  fireEvent.pointerDown(review, { button: 0, clientX: 220, clientY: 140 })
  fireEvent.pointerUp(pane(), { button: 0, clientX: 220, clientY: 140 })
  fireEvent.click(pane(), { detail: 1, clientX: 220, clientY: 140 })
  expect(screen.getAllByRole('group', { name: 'New node node' })).toHaveLength(
    2,
  )
  expect(edges()).toHaveLength(5)
})

it('applies force control changes to the node positions', () => {
  render(<Demos standaloneExample="force-layout" />)
  const strength = screen.getByRole('slider', { name: 'Strength' })
  const distance = screen.getByRole('slider', { name: 'Distance' })
  const node = screen.getByRole('group', { name: 'Review node' })
  const initialPosition = node.style.left
  expect(strength).toHaveValue('-1000')
  expect(distance).toHaveValue('150')

  fireEvent.change(strength, { target: { value: '-1500' } })
  expect(node.style.left).not.toBe(initialPosition)
  const nextPosition = node.style.left
  fireEvent.change(distance, { target: { value: '240' } })
  expect(node.style.left).not.toBe(nextPosition)

  fireEvent.change(strength, { target: { value: '0' } })
  fireEvent.change(distance, { target: { value: '0' } })
  expect(strength).toHaveValue('0')
  expect(distance).toHaveValue('0')
  expect(Number.isFinite(parseFloat(node.style.left))).toBe(true)
})

it('separates overlapping pane additions during the force simulation', () => {
  render(<Demos standaloneExample="force-layout" />)
  fireEvent.click(pane(), { clientX: 450, clientY: 310 })
  fireEvent.click(pane(), { clientX: 450, clientY: 310 })
  const [first, second] = screen.getAllByRole('group', {
    name: 'New node node',
  })
  expect(first.style.left).toBe(second.style.left)

  fireEvent.click(screen.getByRole('button', { name: 'Relax graph' }))
  expect(first.style.left).not.toBe(second.style.left)
  expect(Number.isFinite(parseFloat(first.style.left))).toBe(true)
  expect(Number.isFinite(parseFloat(second.style.left))).toBe(true)
})

it('adds a node at the zoomed pane position and restores its ID and position on redo', () => {
  render(<Demos standaloneExample="undo-redo" />)
  const undo = screen.getByRole('button', { name: 'Undo' })
  const redo = screen.getByRole('button', { name: 'Redo' })
  const stage = pane().parentElement?.parentElement
  if (!stage) throw new Error('The pane must be inside its stage')
  vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(20, 35, 800, 520),
  )
  expect(
    screen.queryByRole('group', { name: 'New node node' }),
  ).not.toBeInTheDocument()
  expect(undo).toBeDisabled()
  expect(redo).toBeDisabled()

  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  fireEvent.click(pane(), { clientX: 380, clientY: 311 })
  const node = screen.getByRole('group', { name: 'New node node' })
  const id = node.dataset.id
  expect(node).toHaveStyle({ left: '200px', top: '150px' })
  expect(undo).toBeEnabled()

  fireEvent.click(undo)
  expect(
    screen.queryByRole('group', { name: 'New node node' }),
  ).not.toBeInTheDocument()
  expect(redo).toBeEnabled()
  fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true, shiftKey: true })
  const restored = screen.getByRole('group', { name: 'New node node' })
  expect(restored.dataset.id).toBe(id)
  expect(restored).toHaveStyle({ left: '200px', top: '150px' })

  fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
  fireEvent.click(pane(), { clientX: 440, clientY: 311 })
  expect(redo).toBeDisabled()
  expect(screen.getByRole('group', { name: 'New node node' })).toHaveStyle({
    left: '250px',
    top: '150px',
  })
})

it('does not add an undoable node after dragging the pane', () => {
  render(<Demos standaloneExample="undo-redo" />)
  const surface = pane()
  fireEvent.pointerDown(surface, { button: 0, clientX: 100, clientY: 100 })
  fireEvent.pointerMove(surface, { clientX: 250, clientY: 260 })
  fireEvent.pointerUp(surface, { button: 0, clientX: 250, clientY: 260 })
  fireEvent.click(surface, { detail: 1, clientX: 250, clientY: 260 })
  expect(
    screen.queryByRole('group', { name: 'New node node' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
})
