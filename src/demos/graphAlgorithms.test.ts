import { describe, expect, it } from 'vitest'
import type { Graph } from '../freeflow/canvas/model'
import { addTreeChild, insertTreeNode, visibleTree } from './graphAlgorithms'

const graph: Graph = {
  nodes: [
    {
      id: 'root',
      label: 'Root',
      kind: 'trigger',
      x: 0,
      y: 0,
      width: 120,
      height: 60,
      color: '#9c76ce',
    },
    {
      id: 'child',
      label: 'Child',
      kind: 'process',
      x: 0,
      y: 0,
      width: 120,
      height: 60,
      color: '#5785bd',
    },
    {
      id: 'leaf',
      label: 'Leaf',
      kind: 'output',
      x: 0,
      y: 0,
      width: 120,
      height: 60,
      color: '#548d73',
    },
  ],
  edges: [
    {
      id: 'root-child',
      source: 'root',
      target: 'child',
      label: '',
      type: 'step',
    },
    {
      id: 'child-leaf',
      source: 'child',
      target: 'leaf',
      label: '',
      type: 'step',
    },
  ],
}

describe('Advanced graph algorithms', () => {
  it('hides collapsed descendants while retaining the full graph', () => {
    expect(
      visibleTree(graph, new Set(['root'])).nodes.map((node) => node.id),
    ).toEqual(['root', 'child'])
    expect(visibleTree(graph, new Set(['root', 'child'])).nodes).toHaveLength(3)
  })

  it('adds children and splits edges through inserted nodes', () => {
    const withChild = addTreeChild(graph, 'root')
    expect(withChild.nodes).toHaveLength(4)
    const inserted = insertTreeNode(graph, 'root-child', graph.nodes[1])
    expect(inserted.nodes).toHaveLength(4)
    expect(
      inserted.edges.find((edge) => edge.id === 'root-child'),
    ).toBeUndefined()
    expect(inserted.edges).toHaveLength(3)
  })
})
