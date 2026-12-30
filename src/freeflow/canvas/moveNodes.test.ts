import { expect, it } from 'vitest'
import { expandParents, moveNodes } from './moveNodes'
const box = (id: string, x: number, y: number, width = 100, height = 40) => ({
  id,
  x,
  y,
  width,
  height,
  kind: 'process',
  label: id,
  color: '#888888',
})
const nodes = [
  box('first', 0, 0),
  box('second', 100, 85),
  box('fixed', 180, 190, 40, 80),
]
const motion = {
  origins: new Map(nodes.slice(0, 2).map((n) => [n.id, { x: n.x, y: n.y }])),
  anchorId: 'first',
  delta: { x: 79, y: 147 },
  snap: true,
  snapGrid: [20, 20] as [number, number],
  guides: true,
  zoom: 1,
}
it('snaps left, right, and center guides while preserving group offsets', () => {
  const moved = moveNodes(nodes, motion)
  expect(moved.guides).toEqual({ x: 180, y: 190 })
  expect(moved.nodes[0]).toMatchObject({ x: 80, y: 150 })
  expect(moved.nodes[1]).toMatchObject({ x: 180, y: 235 })
})
it('clips the whole selection to its extents after grid snapping', () => {
  const moved = moveNodes(nodes, {
    ...motion,
    guides: false,
    extent: [
      [0, 0],
      [210, 140],
    ],
  })
  expect(moved.nodes[1]).toMatchObject({ x: 110, y: 100 })
  expect(moved.nodes[0]).toMatchObject({ x: 10, y: 15 })
})

it('expands parents across right, bottom, left, top, and nested boundaries when enabled', () => {
  const grandparent = box('gp', 0, 0, 300, 260)
  const parent = { ...box('p', 40, 40, 200, 150), parentId: 'gp' }
  const child = { ...box('c', 200, 170, 100, 50), parentId: 'p' }
  const sibling = { ...box('s', 80, 90, 60, 40), parentId: 'p' }
  const disabled = expandParents(
    [grandparent, parent, child, sibling],
    new Set(['c']),
    () => false,
  )
  expect(disabled[1]).toMatchObject({ x: 40, y: 40, width: 200, height: 150 })
  const rightBottom = expandParents(
    [grandparent, parent, child, sibling],
    new Set(['c']),
    (id) => id === 'c' || id === 'p',
  )
  expect(rightBottom[1]).toMatchObject({
    x: 40,
    y: 40,
    width: 260,
    height: 180,
  })
  expect(rightBottom[3]).toMatchObject({ x: 80, y: 90 })
  const crossedTopLeft = { ...child, x: -20, y: -10 }
  const topLeft = expandParents(
    [grandparent, parent, crossedTopLeft, sibling],
    new Set(['c']),
    (id) => id === 'c' || id === 'p',
  )
  expect(topLeft[1]).toMatchObject({
    x: -20,
    y: -10,
    width: 260,
    height: 200,
  })
  expect(topLeft[0]).toMatchObject({
    x: -20,
    y: -10,
    width: 320,
    height: 270,
  })
  expect(topLeft[3]).toMatchObject({ x: 80, y: 90 })
  const draggedTogether = expandParents(
    [grandparent, parent, crossedTopLeft, sibling],
    new Set(['p', 'c']),
    () => true,
  )
  expect(draggedTogether[1]).toMatchObject({
    x: 40,
    y: 40,
    width: 200,
    height: 150,
  })
})
