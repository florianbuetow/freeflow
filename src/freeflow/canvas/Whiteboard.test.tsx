import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Whiteboard, { type BoardTool } from './Whiteboard'
import { getTemplate } from '../../editor/templates'
import type { Point } from './model'
function gesture(
  tool: BoardTool,
  points: Point[],
  graph = getTemplate('product-release'),
) {
  const onChange = vi.fn(),
    onSelect = vi.fn()
  render(
    <Whiteboard
      tool={tool}
      graph={graph}
      onChange={onChange}
      onSelect={onSelect}
      viewport={{ x: 0, y: 0, zoom: 1 }}
    />,
  )
  const svg = screen.getByLabelText(tool + ' surface')
  Object.assign(svg, { setPointerCapture: vi.fn() })
  const event = (p: Point) => ({
    clientX: p.x,
    clientY: p.y,
    pointerId: 1,
    button: 0,
  })
  fireEvent.pointerDown(svg, event(points[0]))
  for (const p of points.slice(1, -1)) fireEvent.pointerMove(svg, event(p))
  fireEvent.pointerUp(svg, event(points[points.length - 1]))
  return { onChange, onSelect }
}
describe('Whiteboard gestures', () => {
  it('creates a normalized freehand stroke', () => {
    const { onChange } = gesture('draw', [
      { x: 10, y: 15 },
      { x: 40, y: 25 },
      { x: 50, y: 35 },
    ])
    expect(onChange.mock.calls[0][0].nodes.at(-1)).toMatchObject({
      kind: 'drawing',
      width: 40,
      height: 20,
      stroke: [
        { x: 0, y: 0 },
        { x: 0.75, y: 0.5 },
        { x: 1, y: 1 },
      ],
    })
  })
  it('draws rectangles when dragging backwards', () => {
    const { onChange } = gesture('rectangle', [
      { x: 70, y: 50 },
      { x: 10, y: 10 },
    ])
    expect(onChange.mock.calls[0][0].nodes.at(-1)).toMatchObject({
      kind: 'rectangle',
      width: 60,
      height: 40,
      x: 10,
      y: 10,
    })
  })
  it('selects by polygon containment', () => {
    const { onSelect } = gesture('lasso', [
      { x: 0, y: 100 },
      { x: 240, y: 100 },
      { x: 240, y: 280 },
      { x: 0, y: 280 },
      { x: 0, y: 100 },
    ])
    expect(onSelect).toHaveBeenCalledWith(['idea'])
  })
  it('erases an intersected node and attached edges', () => {
    const { onChange } = gesture('erase', [
      { x: 0, y: 190 },
      { x: 225, y: 190 },
    ])
    const graph = onChange.mock.calls[0][0]
    expect(graph.nodes).toHaveLength(4)
    expect(graph.edges).toHaveLength(3)
  })
})

function bentGraph() {
  const graph = getTemplate('product-release')
  graph.nodes = [
    { ...graph.nodes[0], x: 0, y: 0, width: 40, height: 40 },
    { ...graph.nodes[1], x: 40, y: 220, width: 40, height: 40 },
  ]
  graph.edges = [graph.edges[0]]
  return graph
}
it('erases the visible Bézier arc away from its chord', () => {
  const { onChange } = gesture(
    'erase',
    [
      { x: 65, y: 54 },
      { x: 73, y: 54 },
    ],
    bentGraph(),
  )
  expect(onChange.mock.calls[0][0].edges).toHaveLength(0)
})
it('keeps a Bézier curve when only its chord crosses the eraser', () => {
  const { onChange } = gesture(
    'erase',
    [
      { x: 39, y: 54 },
      { x: 41, y: 54 },
    ],
    bentGraph(),
  )
  expect(onChange).not.toHaveBeenCalled()
})
it('saves coalesced pen samples and their pressure in graph coordinates', () => {
  const onChange = vi.fn()
  render(
    <Whiteboard
      tool="draw"
      graph={{ nodes: [], edges: [] }}
      onChange={onChange}
      onSelect={vi.fn()}
      viewport={{ x: 0, y: 0, zoom: 2 }}
    />,
  )
  const svg = screen.getByLabelText('draw surface')
  Object.assign(svg, { setPointerCapture: vi.fn() })
  const pen = (type: string, x: number, pressure: number) =>
    new PointerEvent(type, {
      bubbles: true,
      clientX: x,
      clientY: x,
      pointerId: 3,
      pointerType: 'pen',
      pressure,
      button: 0,
    })
  fireEvent(svg, pen('pointerdown', 10, 0.2))
  const move = pen('pointermove', 30, 0.8)
  Object.assign(move, {
    getCoalescedEvents: () => [pen('pointermove', 20, 0.4), move],
  })
  fireEvent(svg, move)
  fireEvent(svg, pen('pointerup', 40, 0))
  const stroke = onChange.mock.lastCall?.[0].nodes[0].stroke
  expect(stroke).toHaveLength(4)
  expect(stroke[1].pressure).toBeCloseTo(0.4)
  expect(stroke[2].x).toBeCloseTo(2 / 3)
})
