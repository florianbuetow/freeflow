import { describe, expect, it } from 'vitest'
import { getTemplate } from '../../editor/templates'
import { layoutGraph } from '../../layout/graphLayout'
import {
  collapseGroup,
  copySubgraph,
  createEdge,
  createNode,
  deleteElements,
  expandGroup,
  getVisibleGraph,
  groupNodes,
  importGraph,
  pasteSubgraph,
  ungroupNodes,
  type Graph,
} from './model'

const graph: Graph = {
  nodes: [
    {
      id: 'a',
      label: 'A',
      kind: 'input',
      x: 0,
      y: 0,
      width: 100,
      height: 60,
      color: '#fff',
    },
    {
      id: 'b',
      label: 'B',
      kind: 'output',
      x: 200,
      y: 0,
      width: 100,
      height: 60,
      color: '#eee',
    },
  ],
  edges: [
    { id: 'ab', source: 'a', target: 'b', label: 'next', type: 'bezier' },
  ],
}

describe('graph model', () => {
  it('creates nodes and edges with collision-free ids', () => {
    const withNode = createNode(graph, {
      label: 'C',
      kind: 'process',
      x: 0,
      y: 90,
      width: 100,
      height: 60,
      color: '#ddd',
    })
    const withEdge = createEdge(withNode.graph, {
      source: 'b',
      target: withNode.node.id,
      label: '',
      type: 'straight',
    })
    expect(withNode.node.id).toBe('node-1')
    expect(withEdge.edge.id).toBe('edge-1')
    expect(withEdge.graph.edges).toHaveLength(2)
  })

  it('rejects invalid imports and returns an isolated valid graph', () => {
    expect(() =>
      importGraph({
        nodes: graph.nodes,
        edges: [{ ...graph.edges[0], target: 'missing' }],
      }),
    ).toThrow(/unknown node/)
    expect(() =>
      importGraph({ nodes: [{ ...graph.nodes[0], width: 0 }], edges: [] }),
    ).toThrow(/positive/)
    const imported = importGraph(graph)
    imported.nodes[0].label = 'Changed'
    expect(graph.nodes[0].label).toBe('A')
  })

  it('copies and pastes connected selections with remapped ids', () => {
    const clipboard = copySubgraph(graph, ['a', 'b'])
    const pasted = pasteSubgraph(graph, clipboard, { x: 20, y: 30 })
    expect(pasted.nodeIds).toEqual(['a-1', 'b-1'])
    expect(pasted.graph.nodes.find((node) => node.id === 'a-1')).toMatchObject({
      x: 20,
      y: 30,
    })
    expect(pasted.graph.edges.at(-1)).toMatchObject({
      source: 'a-1',
      target: 'b-1',
    })
  })

  it('retains explicit edge selections and pastes only edges whose endpoints travel together', () => {
    const source = {
      ...graph,
      edges: [
        {
          ...graph.edges[0],
          points: [{ x: 120, y: 30 }],
          freeflow: { sourceHandle: 'out', targetHandle: 'in' },
        },
      ],
    }
    const edgeOnly = copySubgraph(source, [], ['ab'])
    expect(edgeOnly.edges).toEqual(source.edges)
    expect(
      pasteSubgraph(source, edgeOnly, { x: 48, y: 48 }).graph.edges,
    ).toEqual(source.edges)
    expect(
      pasteSubgraph({ nodes: [], edges: [] }, edgeOnly, { x: 48, y: 48 }).graph
        .edges,
    ).toEqual([])
    const mixed = copySubgraph(source, ['a'], ['ab'])
    expect(mixed.edges).toEqual(source.edges)
    expect(pasteSubgraph(source, mixed, { x: 48, y: 48 }).graph.edges).toEqual(
      source.edges,
    )
    const pasted = pasteSubgraph(
      source,
      copySubgraph(source, ['a', 'b'], ['ab']),
      { x: 48, y: 48 },
    )
    expect(pasted.graph.edges.at(-1)).toMatchObject({
      id: 'ab-1',
      source: 'a-1',
      target: 'b-1',
      points: [{ x: 168, y: 78 }],
      freeflow: { sourceHandle: 'out', targetHandle: 'in' },
    })
  })

  it('cuts a group while detaching protected descendants and removing their dangling edges', () => {
    const group = { ...graph.nodes[0], id: 'group', kind: 'group' }
    const protectedChild = {
      ...graph.nodes[0],
      parentId: group.id,
      freeflow: { deletable: false },
    }
    const removableChild = { ...graph.nodes[1], parentId: group.id }
    const grouped = {
      nodes: [group, protectedChild, removableChild],
      edges: graph.edges,
    }
    const clip = copySubgraph(grouped, [group.id])
    const cut = deleteElements(grouped, [group.id, protectedChild.id])

    expect(cut.nodes).toEqual([
      { ...graph.nodes[0], freeflow: { deletable: false } },
    ])
    expect(cut.edges).toEqual([])
    expect(importGraph(cut)).toEqual(cut)

    const pasted = pasteSubgraph(cut, clip, { x: 48, y: 48 })
    expect(pasted.graph.nodes.find((node) => node.id === 'a-1')).toMatchObject({
      parentId: 'group-1',
      freeflow: { deletable: false },
    })
    expect(pasted.graph.edges).toEqual([
      { ...graph.edges[0], id: 'ab-1', source: 'a-1', target: 'b-1' },
    ])
  })

  it('groups, collapses, expands, and ungroups nodes', () => {
    const grouped = groupNodes(graph, ['a', 'b'], 'Phase', '#eee')
    expect(
      grouped.graph.nodes.filter((node) => node.parentId === grouped.groupId),
    ).toHaveLength(2)
    const collapsed = collapseGroup(new Set(), grouped.groupId)
    expect(getVisibleGraph(grouped.graph, collapsed).nodes).toHaveLength(1)
    expect(
      getVisibleGraph(grouped.graph, expandGroup(collapsed, grouped.groupId))
        .nodes,
    ).toHaveLength(3)
    expect(
      ungroupNodes(grouped.graph, grouped.groupId).nodes.every(
        (node) => node.parentId === undefined,
      ),
    ).toBe(true)
  })

  it('deletes groups with their descendants and connected edges', () => {
    const grouped = groupNodes(graph, ['a', 'b'], 'Phase', '#eee')
    expect(deleteElements(grouped.graph, [grouped.groupId])).toEqual({
      nodes: [],
      edges: [],
    })
  })

  it.each(['ranked', 'grid', 'radial', 'force'] as const)(
    'lays out a graph in %s mode',
    (mode) => {
      const laidOut = layoutGraph(graph, {
        mode,
        direction: 'left-to-right',
        origin: { x: 50, y: 80 },
        nodeGap: 130,
        rankGap: 240,
      })
      expect(laidOut.nodes).toHaveLength(2)
      expect(
        laidOut.nodes.every(
          (node) => Number.isFinite(node.x) && Number.isFinite(node.y),
        ),
      ).toBe(true)
      expect(laidOut.nodes[0]).not.toBe(graph.nodes[0])
      expect(Math.min(...laidOut.nodes.map((node) => node.x))).toBe(50)
      expect(Math.min(...laidOut.nodes.map((node) => node.y))).toBe(80)
    },
  )

  it('uses the requested grid direction to choose the traversal axis', () => {
    const source = {
      nodes: Array.from({ length: 4 }, (_, index) => ({
        ...graph.nodes[0],
        id: String(index),
      })),
      edges: [],
    }
    const options = {
      mode: 'grid' as const,
      origin: { x: 10, y: 20 },
      nodeGap: 12,
      rankGap: 18,
    }
    const horizontal = layoutGraph(source, {
      ...options,
      direction: 'left-to-right',
    })
    const vertical = layoutGraph(source, {
      ...options,
      direction: 'top-to-bottom',
    })
    expect(horizontal.nodes[1].x).toBeGreaterThan(horizontal.nodes[0].x)
    expect(horizontal.nodes[1].y).toBe(horizontal.nodes[0].y)
    expect(vertical.nodes[1].x).toBe(vertical.nodes[0].x)
    expect(vertical.nodes[1].y).toBeGreaterThan(vertical.nodes[0].y)
  })

  it('uses graph edges to rank cycles and pull force-connected nodes together', () => {
    const nodes = Array.from({ length: 5 }, (_, index) => ({
      ...graph.nodes[0],
      id: String(index),
      width: 80 + index * 10,
      height: 40 + index * 5,
    }))
    const source: Graph = {
      nodes,
      edges: [
        { ...graph.edges[0], id: '01', source: '0', target: '1' },
        { ...graph.edges[0], id: '12', source: '1', target: '2' },
        { ...graph.edges[0], id: '20', source: '2', target: '0' },
        { ...graph.edges[0], id: '23', source: '2', target: '3' },
      ],
    }
    const options = {
      origin: { x: 25, y: 35 },
      direction: 'left-to-right' as const,
      nodeGap: 30,
      rankGap: 110,
    }
    const ranked = layoutGraph(source, { ...options, mode: 'ranked' })
    expect(new Set(ranked.nodes.map((node) => node.x)).size).toBeGreaterThan(1)
    const force = layoutGraph(source, { ...options, mode: 'force' })
    const center = (id: string) => {
      const node = force.nodes.find((item) => item.id === id)
      if (!node) throw new Error(`Missing force node ${id}`)
      return { x: node.x + node.width / 2, y: node.y + node.height / 2 }
    }
    const distance = (a: string, b: string) =>
      Math.hypot(center(a).x - center(b).x, center(a).y - center(b).y)
    expect(distance('2', '3')).toBeLessThan(distance('2', '4'))
  })

  it('rejects invalid layout geometry and remaps authored edge bends', () => {
    expect(() =>
      layoutGraph(graph, {
        mode: 'grid',
        direction: 'left-to-right',
        origin: { x: 0, y: 0 },
        nodeGap: -1,
        rankGap: 20,
      }),
    ).toThrow('Layout gaps and origin')
    const points = [
      { x: 80, y: 120 },
      { x: 180, y: -40 },
    ]
    const laidOut = layoutGraph(
      { ...graph, edges: [{ ...graph.edges[0], points }] },
      {
        mode: 'ranked',
        direction: 'top-to-bottom',
        origin: { x: 20, y: 30 },
        nodeGap: 20,
        rankGap: 60,
      },
    )
    expect(laidOut.edges[0].points).toHaveLength(2)
    expect(laidOut.edges[0].points).not.toEqual(points)
    expect(
      laidOut.edges[0].points?.every(
        (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
      ),
    ).toBe(true)
    const sourceAfter = laidOut.nodes.find((node) => node.id === 'a')
    const targetAfter = laidOut.nodes.find((node) => node.id === 'b')
    if (!sourceAfter || !targetAfter)
      throw new Error('Missing laid out endpoints')
    const firstLength = Math.hypot(80 - 50, 120 - 30)
    const totalLength =
      firstLength +
      Math.hypot(180 - 80, -40 - 120) +
      Math.hypot(250 - 180, 30 + 40)
    const progress = firstLength / totalLength
    const firstPoint = laidOut.edges[0].points?.[0]
    expect(firstPoint?.x).toBeCloseTo(
      80 + sourceAfter.x * (1 - progress) + (targetAfter.x - 200) * progress,
    )
    expect(firstPoint?.y).toBeCloseTo(
      120 + sourceAfter.y * (1 - progress) + targetAfter.y * progress,
    )
  })

  it('provides isolated, left-to-right workflow templates', () => {
    const template = getTemplate('product-release')
    expect(template.nodes[0].label).toBe('Product idea')
    expect(template.nodes.at(-1)?.label).toBe('Release')
    expect(template.nodes[0].x).toBeLessThan(template.nodes.at(-1)?.x ?? 0)
    template.nodes[0].label = 'Changed'
    expect(getTemplate('product-release').nodes[0].label).toBe('Product idea')
    expect(() => getTemplate('missing')).toThrow(/Unknown template/)
  })

  it('lays out children inside a group and preserves containment', () => {
    const grouped = groupNodes(graph, ['a', 'b'], 'Phase', '#eee').graph
    const laidOut = layoutGraph(grouped, {
      mode: 'grid',
      direction: 'left-to-right',
      origin: { x: 500, y: 300 },
      nodeGap: 130,
      rankGap: 240,
    })
    const afterGroup = laidOut.nodes.find((node) => node.kind === 'group')
    const first = laidOut.nodes.find((node) => node.id === 'a')
    const second = laidOut.nodes.find((node) => node.id === 'b')
    if (!afterGroup || !first || !second)
      throw new Error('Expected laid out grouped nodes')
    expect(second.x).toBeGreaterThan(first.x + first.width)
    for (const child of [first, second]) {
      expect(child.x).toBeGreaterThan(afterGroup.x)
      expect(child.y).toBeGreaterThan(afterGroup.y)
      expect(child.x + child.width).toBeLessThan(
        afterGroup.x + afterGroup.width,
      )
      expect(child.y + child.height).toBeLessThan(
        afterGroup.y + afterGroup.height,
      )
    }
  })

  it('recursively lays out nested groups and handles empty graphs', () => {
    const third = {
      ...graph.nodes[0],
      id: 'c',
      x: 400,
      label: 'C',
    }
    const source = { nodes: [...graph.nodes, third], edges: graph.edges }
    const inner = groupNodes(source, ['a', 'b'], 'Inner', '#eee')
    const outer = groupNodes(inner.graph, [inner.groupId, 'c'], 'Outer', '#ddd')
    const laidOut = layoutGraph(outer.graph, {
      mode: 'ranked',
      direction: 'top-to-bottom',
      origin: { x: 70, y: 90 },
      nodeGap: 24,
      rankGap: 80,
    })
    const byId = new Map(laidOut.nodes.map((node) => [node.id, node]))
    for (const node of laidOut.nodes) {
      if (!node.parentId) continue
      const parent = byId.get(node.parentId)
      if (!parent) throw new Error(`Missing parent ${node.parentId}`)
      expect(node.x).toBeGreaterThan(parent.x)
      expect(node.y).toBeGreaterThan(parent.y)
      expect(node.x + node.width).toBeLessThan(parent.x + parent.width)
      expect(node.y + node.height).toBeLessThan(parent.y + parent.height)
    }
    expect(
      layoutGraph(
        { nodes: [], edges: [] },
        {
          mode: 'force',
          direction: 'left-to-right',
          origin: { x: 0, y: 0 },
          nodeGap: 20,
          rankGap: 60,
        },
      ),
    ).toEqual({ nodes: [], edges: [] })
  })

  it('validates and clones normalized drawing strokes', () => {
    const drawing = {
      nodes: [
        {
          ...graph.nodes[0],
          stroke: [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
          ],
        },
      ],
      edges: [],
    }
    const imported = importGraph(drawing)
    expect(imported.nodes[0].stroke).toEqual(drawing.nodes[0].stroke)
    expect(imported.nodes[0].stroke).not.toBe(drawing.nodes[0].stroke)
    expect(() =>
      importGraph({
        ...drawing,
        nodes: [
          {
            ...drawing.nodes[0],
            stroke: [
              { x: 2, y: 0 },
              { x: 1, y: 1 },
            ],
          },
        ],
      }),
    ).toThrow(/normalized/)
  })
})
it('preserves nesting when regrouping siblings and detaches separately copied children', () => {
  const graph = getTemplate('product-release'),
    outer = groupNodes(
      graph,
      ['idea', 'research', 'prototype'],
      'Plan',
      '#eef2da',
    ),
    inner = groupNodes(
      outer.graph,
      ['research', 'prototype'],
      'Design',
      '#ccdddd',
    )
  expect(inner.graph.nodes.find((n) => n.id === inner.groupId)?.parentId).toBe(
    outer.groupId,
  )
  const clip = copySubgraph(inner.graph, ['research'])
  expect(importGraph(clip).nodes[0].parentId).toBeUndefined()
  const pasted = pasteSubgraph(
    { nodes: [], edges: [] },
    copySubgraph(inner.graph, [outer.groupId]),
    { x: 48, y: 48 },
  )
  expect(importGraph(pasted.graph).nodes).toHaveLength(5)
  expect(
    pasted.graph.nodes.find((node) => node.id === inner.groupId + '-1')
      ?.parentId,
  ).toBe(outer.groupId + '-1')
  expect(
    pasted.graph.nodes.find((node) => node.id === 'research-1')?.parentId,
  ).toBe(inner.groupId + '-1')
  expect(
    getVisibleGraph(inner.graph, new Set([outer.groupId])).nodes.map(
      (n) => n.id,
    ),
  ).not.toContain('research')
  expect(
    ungroupNodes(inner.graph, inner.groupId).nodes.find(
      (n) => n.id === 'research',
    )?.parentId,
  ).toBe(outer.groupId)
})
it('allocates room for variable dimensions in every layout mode', () => {
  const graph = getTemplate('product-release')
  for (const mode of ['ranked', 'grid', 'radial', 'force'] as const)
    for (const direction of ['left-to-right', 'top-to-bottom'] as const) {
      const { nodes } = layoutGraph(graph, {
        mode,
        direction,
        nodeGap: 12,
        rankGap: 18,
        origin: { x: 0, y: 0 },
      })
      nodes.forEach((a, i) =>
        nodes
          .slice(i + 1)
          .forEach((b) =>
            expect(
              a.x + a.width <= b.x ||
                b.x + b.width <= a.x ||
                a.y + a.height <= b.y ||
                b.y + b.height <= a.y,
            ).toBe(true),
          ),
      )
    }
})

it('separates two tall radial nodes by the requested gap', () => {
  const base = {
    id: 'a',
    label: 'Tall',
    kind: 'process',
    color: '#ffffff',
    x: 0,
    y: 0,
    width: 20,
    height: 300,
  }
  const laid = layoutGraph(
    { nodes: [base, { ...base, id: 'b' }], edges: [] },
    {
      mode: 'radial',
      origin: { x: 0, y: 0 },
      direction: 'left-to-right',
      rankGap: 0,
      nodeGap: 30,
    },
  )
  expect(Math.abs(laid.nodes[0].y - laid.nodes[1].y)).toBeGreaterThanOrEqual(
    330,
  )
})

it('validates node and edge freeflow metadata on import', () => {
  expect(() =>
    importGraph({
      nodes: [{ ...graph.nodes[0], freeflow: [] }],
      edges: [],
    }),
  ).toThrow(/freeflow must be an object/)
  expect(() =>
    importGraph({
      nodes: [{ ...graph.nodes[0], freeflow: { deletable: 'yes' } }],
      edges: [],
    }),
  ).toThrow(/freeflow\.deletable must be a boolean/)
  expect(() =>
    importGraph({
      nodes: graph.nodes,
      edges: [{ ...graph.edges[0], freeflow: [] }],
    }),
  ).toThrow(/freeflow must be an object/)
  expect(() =>
    importGraph({
      nodes: graph.nodes,
      edges: [{ ...graph.edges[0], freeflow: { animated: 1 } }],
    }),
  ).toThrow(/freeflow\.animated must be a boolean/)
  expect(() =>
    importGraph({
      nodes: graph.nodes,
      edges: [{ ...graph.edges[0], freeflow: { sourceHandle: 42 } }],
    }),
  ).toThrow(/freeflow\.sourceHandle must be a string or null/)
})
