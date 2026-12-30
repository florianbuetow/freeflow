import { describe, expect, it } from 'vitest'
import type { Graph } from '../freeflow/canvas/model'
import { layoutWithD3Force, layoutWithEngine } from './engines'

const graph: Graph = {
  nodes: [
    {
      id: 'root',
      label: 'Root',
      kind: 'input',
      x: 0,
      y: 0,
      width: 190,
      height: 70,
      color: '#aaa',
    },
    {
      id: 'small',
      label: 'Small',
      kind: 'process',
      x: 0,
      y: 0,
      width: 90,
      height: 44,
      color: '#bbb',
    },
    {
      id: 'wide',
      label: 'Wide',
      kind: 'process',
      x: 0,
      y: 0,
      width: 260,
      height: 88,
      color: '#ccc',
    },
  ],
  edges: [
    {
      id: 'root-small',
      source: 'root',
      target: 'small',
      label: '',
      type: 'step',
    },
    {
      id: 'root-wide',
      source: 'root',
      target: 'wide',
      label: '',
      type: 'step',
    },
  ],
}

describe('public layout engines', () => {
  it('positions a fork and a disconnected pair with equal rank spacing', async () => {
    const fixture: Graph = {
      nodes: Array.from({ length: 5 }, (_, index) => ({
        id: String(index + 1),
        label: 'Node ' + (index + 1),
        kind: 'process',
        x: 0,
        y: 0,
        width: 150,
        height: 37,
        color: '#aaa',
      })),
      edges: [
        ['1', '2'],
        ['1', '3'],
        ['4', '5'],
      ].map(([source, target]) => ({
        id: source + '-' + target,
        source,
        target,
        label: '',
        type: 'step' as const,
      })),
    }
    const result = await layoutWithEngine(fixture, {
      engine: 'dagre',
      direction: 'top-to-bottom',
      nodeGap: 50,
      rankGap: 50,
      origin: { x: 0, y: 0 },
    })
    expect(result.nodes.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: '1', x: 100, y: 0 },
      { id: '2', x: 200, y: 87 },
      { id: '3', x: 0, y: 87 },
      { id: '4', x: 400, y: 0 },
      { id: '5', x: 400, y: 87 },
    ])
  })

  it('uses Dagre dimensions, compound parents, spacing, and all directions', async () => {
    const compound: Graph = {
      nodes: [
        {
          id: 'group',
          label: 'Group',
          kind: 'group',
          x: 0,
          y: 0,
          width: 320,
          height: 210,
          color: '#ddd',
        },
        { ...graph.nodes[0], id: 'inside', parentId: 'group' },
        { ...graph.nodes[1], id: 'outside' },
      ],
      edges: [
        {
          id: 'inside-outside',
          source: 'inside',
          target: 'outside',
          label: '',
          type: 'step',
        },
      ],
    }
    for (const direction of [
      'left-to-right',
      'top-to-bottom',
      'right-to-left',
      'bottom-to-top',
    ] as const) {
      const laidOut = await layoutWithEngine(compound, {
        engine: 'dagre',
        direction,
        nodeGap: 35,
        rankGap: 80,
        origin: { x: 13, y: 17 },
      })
      expect(
        laidOut.nodes.every(
          (node) => Number.isFinite(node.x) && Number.isFinite(node.y),
        ),
      ).toBe(true)
      expect(laidOut.nodes.find((node) => node.id === 'inside')?.parentId).toBe(
        'group',
      )
      const inside = laidOut.nodes.find((node) => node.id === 'inside')!
      const outside = laidOut.nodes.find((node) => node.id === 'outside')!
      expect(
        direction === 'left-to-right'
          ? inside.x < outside.x
          : direction === 'right-to-left'
            ? inside.x > outside.x
            : direction === 'top-to-bottom'
              ? inside.y < outside.y
              : inside.y > outside.y,
      ).toBe(true)
    }
  })

  it('uses D3 tree coordinates and rejects graphs that are not strict trees', async () => {
    const result = await layoutWithEngine(graph, {
      engine: 'hierarchy',
      direction: 'top-to-bottom',
      nodeGap: 25,
      rankGap: 60,
      origin: { x: 8, y: 12 },
    })
    const root = result.nodes.find((node) => node.id === 'root')!
    expect(
      result.nodes
        .filter((node) => node.id !== 'root')
        .every((node) => node.y > root.y),
    ).toBe(true)
    const forest = await layoutWithEngine(
      {
        ...graph,
        nodes: [
          ...graph.nodes,
          {
            ...graph.nodes[0],
            id: 'independent',
            label: 'Independent root',
          },
        ],
      },
      {
        engine: 'hierarchy',
        direction: 'left-to-right',
        nodeGap: 25,
        rankGap: 60,
        origin: { x: 8, y: 12 },
      },
    )
    expect(forest.nodes).toHaveLength(4)
    const multiParent: Graph = {
      ...graph,
      edges: [
        ...graph.edges,
        {
          id: 'small-wide',
          source: 'small',
          target: 'wide',
          label: '',
          type: 'step',
        },
      ],
    }
    await expect(
      layoutWithEngine(multiParent, {
        engine: 'hierarchy',
        direction: 'top-to-bottom',
        nodeGap: 20,
        rankGap: 40,
        origin: { x: 0, y: 0 },
      }),
    ).rejects.toThrow('multiple parents')
    await expect(
      layoutWithEngine(
        {
          ...graph,
          edges: [
            ...graph.edges,
            {
              id: 'cycle',
              source: 'wide',
              target: 'root',
              label: '',
              type: 'step',
            },
          ],
        },
        {
          engine: 'hierarchy',
          direction: 'top-to-bottom',
          nodeGap: 20,
          rankGap: 40,
          origin: { x: 0, y: 0 },
        },
      ),
    ).rejects.toThrow(/root|acyclic|cycle/)
  })

  it('uses ELK port IDs, preserves cycles, and returns orthogonal route points', async () => {
    const portGraph: Graph = {
      ...graph,
      edges: [
        {
          ...graph.edges[0],
          freeflow: { sourceHandle: 'out-a', targetHandle: 'in-a' },
        },
        {
          ...graph.edges[1],
          freeflow: { sourceHandle: 'out-b', targetHandle: 'in-b' },
        },
        {
          id: 'cycle',
          source: 'wide',
          target: 'root',
          label: '',
          type: 'step',
          freeflow: { sourceHandle: 'back', targetHandle: 'return' },
        },
      ],
    }
    const result = await layoutWithEngine(portGraph, {
      engine: 'elk',
      direction: 'left-to-right',
      nodeGap: 30,
      rankGap: 70,
      origin: { x: 12, y: 18 },
    })
    expect(result.edges).toHaveLength(3)
    expect(result.edges.every((edge) => edge.freeflow)).toBe(true)
    expect(result.edges.some((edge) => (edge.points?.length ?? 0) > 0)).toBe(
      true,
    )
    expect(result.nodes.every((node) => node.x >= 12 && node.y >= 18)).toBe(
      true,
    )
  })

  it('uses ELK compound hierarchy and converts child coordinates to world space', async () => {
    const compound: Graph = {
      nodes: [
        {
          id: 'group',
          label: 'Group',
          kind: 'group',
          x: 0,
          y: 0,
          width: 260,
          height: 180,
          color: '#ddd',
        },
        { ...graph.nodes[0], id: 'child', parentId: 'group' },
        { ...graph.nodes[1], id: 'sibling', parentId: 'group' },
        { ...graph.nodes[2], id: 'outside' },
      ],
      edges: [
        {
          id: 'child-sibling',
          source: 'child',
          target: 'sibling',
          label: '',
          type: 'step',
        },
        {
          id: 'sibling-outside',
          source: 'sibling',
          target: 'outside',
          label: '',
          type: 'step',
        },
      ],
    }
    const result = await layoutWithEngine(compound, {
      engine: 'elk',
      direction: 'left-to-right',
      nodeGap: 24,
      rankGap: 60,
      origin: { x: 10, y: 14 },
    })
    const group = result.nodes.find((node) => node.id === 'group')!
    const children = result.nodes.filter((node) => node.parentId === group.id)
    expect(
      children.every((node) => node.x >= group.x && node.y >= group.y),
    ).toBe(true)
    expect(
      children.every(
        (node) =>
          node.x + node.width <= group.x + group.width &&
          node.y + node.height <= group.y + group.height,
      ),
    ).toBe(true)
    expect(
      result.edges.find((edge) => edge.id === 'sibling-outside'),
    ).toMatchObject({ type: 'straight' })
  })

  it('runs D3 force ticks and keeps pinned nodes fixed', () => {
    const pinned = graph.nodes[0]
    const result = layoutWithD3Force(graph, {
      strength: 25,
      distance: 140,
      ticks: 40,
      pinnedNodeIds: new Set([pinned.id]),
    })
    expect(result.nodes[0]).toMatchObject({ x: pinned.x, y: pinned.y })
    expect(
      result.nodes
        .slice(1)
        .some(
          (node, index) =>
            node.x !== graph.nodes[index + 1].x ||
            node.y !== graph.nodes[index + 1].y,
        ),
    ).toBe(true)
    expect(() =>
      layoutWithD3Force(graph, {
        strength: -1,
        distance: 10,
        ticks: 1,
        pinnedNodeIds: new Set(),
      }),
    ).toThrow('nonnegative strength')
  })
})
