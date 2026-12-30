import { describe, expect, it, vi } from 'vitest'
import { isConnectionDirectionValid } from './canvas/connection'
import { deleteFlowElements } from './deletion'
import {
  isNodeConnectable,
  isNodeDraggable,
  resolveSelectedNodes,
} from './interactionPolicy'
import { createFlowStore } from './store'

describe('deletion, interactionPolicy, and connection helpers', () => {
  it('cascades deletable children, respects undeletable parents, and honors onBeforeDelete', async () => {
    const store = createFlowStore({
      nodes: [
        { id: 'parent', position: { x: 0, y: 0 }, data: {} },
        {
          id: 'child',
          parentId: 'parent',
          position: { x: 10, y: 10 },
          data: {},
        },
        {
          id: 'locked-parent',
          deletable: false,
          position: { x: 50, y: 0 },
          data: {},
        },
        {
          id: 'locked-child',
          parentId: 'locked-parent',
          position: { x: 60, y: 10 },
          data: {},
        },
      ],
      edges: [{ id: 'e1', source: 'parent', target: 'locked-parent' }],
      viewport: { x: 0, y: 0, zoom: 1 },
    })

    // Deleting an undeletable parent must not delete its child
    const skipped = await deleteFlowElements(store, {
      nodes: [{ id: 'locked-parent' }],
    })
    expect(skipped).toEqual({ deletedNodes: [], deletedEdges: [] })
    expect(store.getState().nodes).toHaveLength(4)

    // Vetoing via before hook leaves graph intact
    const after = vi.fn()
    store.deleteHooks = {
      before: vi.fn(async () => false),
      after,
    }
    const vetoed = await deleteFlowElements(store, {
      nodes: [{ id: 'parent' }],
    })
    expect(vetoed).toEqual({ deletedNodes: [], deletedEdges: [] })
    expect(after).not.toHaveBeenCalled()

    // Filtering via before hook deletes only allowed elements
    store.deleteHooks = {
      before: vi.fn(async ({ nodes }) => ({
        nodes: nodes.filter((n: { id: string }) => n.id === 'child'),
        edges: [],
      })),
      after,
    }
    const partial = await deleteFlowElements(store, {
      nodes: [{ id: 'parent' }],
    })
    expect(partial.deletedNodes.map((n) => n.id)).toEqual(['child'])
    expect(after).toHaveBeenCalledTimes(1)

    // Empty filter result does nothing
    store.deleteHooks = {
      before: vi.fn(async () => ({ nodes: [], edges: [] })),
      after,
    }
    const empty = await deleteFlowElements(store, {
      nodes: [{ id: 'parent' }],
    })
    expect(empty).toEqual({ deletedNodes: [], deletedEdges: [] })
  })

  it('evaluates interaction policies and connection directions', () => {
    const a = { id: 'a', position: { x: 0, y: 0 }, data: {} }
    const b = {
      id: 'b',
      draggable: false,
      connectable: false,
      position: { x: 0, y: 0 },
      data: {},
    }
    const map = new Map([
      ['a', a],
      ['b', b],
    ])
    expect(resolveSelectedNodes([{ id: 'a' }, { id: 'missing' }], map)).toEqual(
      [a],
    )
    expect(isNodeDraggable(a, false, true)).toBe(true)
    expect(isNodeDraggable(b, false, true)).toBe(false)
    expect(isNodeDraggable(a, true, true)).toBe(false)
    expect(isNodeConnectable(a, false, true)).toBe(true)
    expect(isNodeConnectable(b, false, true)).toBe(false)

    expect(isConnectionDirectionValid('source', 'target', 'strict')).toBe(true)
    expect(isConnectionDirectionValid('source', 'source', 'strict')).toBe(false)
    expect(isConnectionDirectionValid('source', 'source', 'loose')).toBe(true)
    expect(isConnectionDirectionValid('target', 'target', 'loose')).toBe(false)
  })
})
