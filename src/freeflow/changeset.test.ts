import { describe, expect, it } from 'vitest'
import { EdgeChangeset, NodeChangeset } from './changeset'

const node = (id: string, data: Record<string, unknown> = {}) => ({
  id,
  data,
  position: { x: 0, y: 0 },
})

describe('changeset public behavior', () => {
  it('stores additions separately, replaces duplicate additions, and appends new nodes', () => {
    const first = { type: 'add' as const, item: node('new'), index: 0 }
    const replacement = {
      type: 'add' as const,
      item: { ...node('new'), data: { version: 2 } },
      index: 2,
    }
    const select = { type: 'select' as const, id: 'existing', selected: true }
    const changes = new NodeChangeset([select, first])
    changes.add(replacement)

    expect(changes.getNewNodes()).toEqual([replacement.item])
    expect(changes.getForNode('new')).toEqual([])
    expect(changes.toArray()).toEqual([replacement, select])
    expect(changes.applyTo([node('existing')])).toEqual([
      { ...node('existing'), selected: true },
      replacement.item,
    ])
  })

  it('removes changes by identity or entity while retaining additions', () => {
    const position = {
      type: 'position' as const,
      id: 'a',
      position: { x: 2, y: 3 },
    }
    const selected = { type: 'select' as const, id: 'a', selected: true }
    const add = { type: 'add' as const, item: node('a') }
    const changes = new NodeChangeset([add, position, selected])
    changes.remove({ ...position })
    expect(changes.getForNode('a')).toEqual([position, selected])
    changes.remove(position)
    expect(changes.getForNode('a')).toEqual([selected])
    changes.removeForNode('a')
    expect(changes.toArray()).toEqual([add])
    expect(changes.isEmpty()).toBe(false)
    changes.remove(add)
    expect(changes.isEmpty()).toBe(true)
  })

  it('clears changes and applies data, dimensions, position, and removal changes', () => {
    const original = { ...node('a'), data: { value: 1 } }
    const changes = new NodeChangeset([
      { type: 'position', id: 'a', position: { x: 4, y: 5 }, dragging: true },
      {
        type: 'dimensions',
        id: 'a',
        dimensions: { width: 50, height: 60 },
        setAttributes: 'width',
        resizing: false,
      },
      { type: 'data', id: 'a', data: { value: 2 } },
    ])
    expect(changes.applyTo([original])).toEqual([
      {
        ...original,
        data: { value: 2 },
        position: { x: 4, y: 5 },
        dragging: true,
        measured: { width: 50, height: 60 },
        width: 50,
        resizing: false,
      },
    ])
    changes.clear()
    expect(changes.isEmpty()).toBe(true)
    expect(changes.applyTo([original])).toEqual([original])
  })

  it('provides equivalent edge helpers and applies changes to new edges', () => {
    const edge = { id: 'edge', source: 'a', target: 'b' }
    const add = { type: 'add' as const, item: edge, index: 0 }
    const select = { type: 'select' as const, id: 'edge', selected: true }
    const changes = new EdgeChangeset([add, select])
    expect(changes.getNewEdges()).toEqual([edge])
    expect(changes.getForEdge('edge')).toEqual([select])
    expect(changes.getByType('add')).toEqual([add])
    expect(changes.applyTo([])).toEqual([{ ...edge, selected: true }])
    changes.removeForEdge('edge')
    expect(changes.toArray()).toEqual([add])
  })

  it('honors add.index and handles remove + add of the same id in order', () => {
    const inserted = new NodeChangeset([
      { type: 'add', item: node('first'), index: 0 },
    ]).applyTo([node('a'), node('b')])
    expect(inserted.map((n) => n.id)).toEqual(['first', 'a', 'b'])

    const replaced = new NodeChangeset([
      { type: 'remove', id: 'a' },
      { type: 'add', item: node('a', { replaced: true }) },
    ]).applyTo([node('a'), node('b')])
    expect(replaced.map((n) => n.id)).toEqual(['b', 'a'])
    expect(replaced[1].data).toEqual({ replaced: true })
  })
})
