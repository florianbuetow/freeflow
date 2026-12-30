import { describe, expect, it } from 'vitest'
import type { Edge, Node } from '../freeflow/types'
import {
  collapseSubflow,
  contrastTextColor,
  copyGraphSelection,
  createGraphHistory,
  expandSubflow,
  getLoopEdgePath,
  getSelfLoopEdgePath,
  hasUncontrolledCycle,
  isTypedPortCompatible,
  pasteGraphSelection,
  pruneOrphanedPortEdges,
} from './graphPrimitives'

describe('graphPrimitives', () => {
  it('evaluates typed port compatibility including any and error rules', () => {
    expect(isTypedPortCompatible('text', ['text', 'json'])).toBe(true)
    expect(isTypedPortCompatible('number', ['text'])).toBe(false)
    expect(isTypedPortCompatible('any', ['json'])).toBe(true)
    expect(isTypedPortCompatible('json', ['any'])).toBe(true)
    expect(isTypedPortCompatible('json', [])).toBe(true)
    expect(isTypedPortCompatible('error', ['any'])).toBe(false)
    expect(isTypedPortCompatible('error', ['error'])).toBe(true)
  })

  it('detects uncontrolled cycles while allowing explicit loop edges', () => {
    const nodes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    const edges = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
      { id: 'e3', source: 'c', target: 'a' },
    ]
    expect(hasUncontrolledCycle(nodes, edges)).toBe(true)
    expect(hasUncontrolledCycle(nodes, edges, new Set(['e3']))).toBe(false)
  })

  it('prunes orphaned edges when dynamic source handles are removed', () => {
    const edges: Edge[] = [
      { id: 'e1', source: 'router', sourceHandle: 'approve', target: 'n1' },
      { id: 'e2', source: 'router', sourceHandle: 'reject', target: 'n2' },
      { id: 'e3', source: 'other', sourceHandle: 'reject', target: 'n3' },
    ]
    const next = pruneOrphanedPortEdges(edges, 'router', new Set(['approve']))
    expect(next.map((edge) => edge.id)).toEqual(['e1', 'e3'])
  })

  it('collapses and expands a subflow while preserving external connections via proxy ports', () => {
    const nodes: Node[] = [
      { id: 'a', position: { x: 0, y: 0 }, data: {} },
      { id: 'b', position: { x: 100, y: 20 }, data: {} },
      { id: 'c', position: { x: 200, y: 40 }, data: {} },
      { id: 'd', position: { x: 350, y: 40 }, data: {} },
    ]
    const edges: Edge[] = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
      { id: 'e3', source: 'c', target: 'd' },
    ]

    const collapsed = collapseSubflow({
      nodes,
      edges,
      selectedIds: new Set(['b', 'c']),
      subflowId: 'sub-1',
      label: 'Inner flow',
    })
    expect(collapsed.nodes.map((n) => n.id)).toEqual(['a', 'd', 'sub-1'])
    expect(collapsed.edges).toHaveLength(2)
    expect(collapsed.edges[0].target).toBe('sub-1')
    expect(collapsed.edges[1].source).toBe('sub-1')

    const expanded = expandSubflow({
      nodes: collapsed.nodes,
      edges: collapsed.edges,
      subflowId: 'sub-1',
    })
    expect(expanded.nodes.map((n) => n.id).sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(expanded.edges).toHaveLength(3)
    expect(expanded.edges.find((e) => e.id === 'e1')?.target).toBe('b')
    expect(expanded.edges.find((e) => e.id === 'e3')?.source).toBe('c')
  })

  it('copies and pastes selected nodes with internal edges and regenerated IDs', () => {
    const nodes: Node[] = [
      { id: 'n1', position: { x: 10, y: 20 }, data: { label: 'A' } },
      { id: 'n2', position: { x: 110, y: 20 }, data: { label: 'B' } },
      { id: 'n3', position: { x: 210, y: 20 }, data: { label: 'C' } },
    ]
    const edges: Edge[] = [
      { id: 'e1', source: 'n1', target: 'n2' },
      { id: 'e2', source: 'n2', target: 'n3' },
    ]
    const clip = copyGraphSelection(nodes, edges, new Set(['n1', 'n2']))
    expect(clip.nodes).toHaveLength(2)
    expect(clip.edges).toHaveLength(1)

    let counter = 0
    const pasted = pasteGraphSelection(
      clip,
      { x: 40, y: 30 },
      (prefix) => `${prefix}-${++counter}`,
    )
    expect(pasted.nodes.map((n) => n.id)).toEqual(['node-1', 'node-2'])
    expect(pasted.nodes[0].position).toEqual({ x: 50, y: 50 })
    expect(pasted.edges[0]).toMatchObject({
      id: 'edge-3',
      source: 'node-1',
      target: 'node-2',
    })
  })

  it('tracks undo/redo history and coalesces batched gestures', () => {
    const history = createGraphHistory<{ count: number }>(10)
    history.push({ count: 0 })
    history.beginBatch({ count: 1 })
    history.beginBatch({ count: 2 })
    history.commitBatch()
    expect(history.canUndo()).toBe(true)
    expect(history.undo({ count: 3 })).toEqual({ count: 1 })
    expect(history.canRedo()).toBe(true)
    expect(history.redo({ count: 1 })).toEqual({ count: 3 })
  })

  it('computes WCAG contrast foreground and loop SVG paths', () => {
    expect(contrastTextColor('#fef3c7')).toBe('#0f172a')
    expect(contrastTextColor('#1e293b')).toBe('#ffffff')
    expect(() => contrastTextColor('not-a-color')).toThrow()
    expect(getLoopEdgePath(100, 20, 10, 20)).toContain('M 100 20')
    expect(getSelfLoopEdgePath(50, 50)).toContain('M 50 50')
  })
})
