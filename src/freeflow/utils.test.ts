import { describe, expect, it } from 'vitest'
import type { Edge, Node } from './types'
import {
  addEdge,
  getConnectedEdges,
  getIncomers,
  getNodesBounds,
  getOutgoers,
  getViewportForBounds,
  isEdge,
  isNode,
  reconnectEdge,
} from './utils'

const nodes: Node[] = [
  { id: 'a', position: { x: 0, y: 0 }, data: {} },
  { id: 'b', position: { x: 100, y: 0 }, data: {} },
  { id: 'c', position: { x: 200, y: 0 }, data: {} },
]
const edges: Edge[] = [
  { id: 'ab', source: 'a', target: 'b' },
  { id: 'bc', source: 'b', target: 'c' },
  { id: 'ac', source: 'a', target: 'c' },
]

describe('graph utility conformance', () => {
  it('guards nodes and edges by their required structural fields', () => {
    expect(isNode(nodes[0])).toBe(true)
    expect(isNode({ ...nodes[0], source: 'a' })).toBe(false)
    expect(isEdge({ id: 'e', source: '', target: '' })).toBe(true)
    expect(isEdge({ id: 'e', source: 'a' })).toBe(false)
  })

  it('preserves graph ordering for connected, incoming, and outgoing lookups', () => {
    expect(getConnectedEdges([nodes[2], nodes[0]], edges)).toEqual(edges)
    expect(getIncomers(nodes[2], nodes, edges)).toEqual([nodes[0], nodes[1]])
    expect(getOutgoers(nodes[0], nodes, edges)).toEqual([nodes[1], nodes[2]])
  })

  it('deduplicates connections by handles and clones accepted edges', () => {
    const existing: Edge[] = [
      {
        id: 'existing',
        source: 'a',
        target: 'b',
        sourceHandle: null,
        targetHandle: null,
      },
    ]
    expect(addEdge({ source: 'a', target: 'b' }, existing)).toBe(existing)
    expect(
      addEdge(
        { source: 'a', target: 'b', sourceHandle: '', targetHandle: '' },
        existing,
      ),
    ).toBe(existing)
    const input: Edge = { id: 'custom', source: 'b', target: 'a' }
    const accepted = addEdge(input, existing)
    expect(accepted).toEqual([...existing, input])
    expect(accepted[1]).not.toBe(input)
    expect(
      addEdge(
        { source: 'a', target: 'b', sourceHandle: 'out', targetHandle: null },
        existing,
      ).at(-1)?.id,
    ).toBe('ff-edge:a:out:b:')
    expect(
      addEdge(
        { source: 'a', target: 'c', sourceHandle: null, targetHandle: null },
        existing,
      ).at(-1),
    ).toEqual({ id: 'ff-edge:a::c:', source: 'a', target: 'c' })
    expect(addEdge({ source: '', target: 'b' }, existing)).toBe(existing)
  })

  it('reconnects without retaining omitted handles and optionally keeps the id', () => {
    const original: Edge = {
      id: 'old',
      source: 'a',
      target: 'b',
      sourceHandle: 'out',
      targetHandle: 'in',
      data: { retained: true },
    }
    expect(
      reconnectEdge(original, { source: 'b', target: 'c' }, [original]),
    ).toEqual([
      {
        id: 'ff-edge:b::c:',
        source: 'b',
        target: 'c',
        sourceHandle: undefined,
        targetHandle: undefined,
        data: { retained: true },
      },
    ])
    expect(
      reconnectEdge(original, { source: 'b', target: 'c' }, [original], {
        shouldReplaceId: false,
      })[0].id,
    ).toBe('old')
    expect(
      reconnectEdge(original, { source: '', target: 'c' }, [original]),
    ).toEqual([original])
  })

  it('uses measured dimensions and per-node origins for bounds', () => {
    expect(
      getNodesBounds(
        [
          {
            id: 'a',
            position: { x: 10, y: 20 },
            data: {},
            width: 100,
            height: 50,
            measured: { width: 80, height: 40 },
          },
          {
            id: 'b',
            position: { x: 200, y: 100 },
            data: {},
            width: 100,
            height: 50,
            origin: [0.5, 0.5],
          },
        ],
        { nodeOrigin: [1, 1] },
      ),
    ).toEqual({ x: -70, y: -20, width: 320, height: 145 })
    expect(getNodesBounds([])).toEqual({ x: 0, y: 0, width: 0, height: 0 })
  })

  it('treats child positions as supplied and supports asymmetric viewport padding', () => {
    expect(
      getNodesBounds([
        {
          id: 'parent',
          position: { x: 100, y: 100 },
          data: {},
          width: 300,
          height: 200,
        },
        {
          id: 'child',
          parentId: 'parent',
          position: { x: 20, y: 30 },
          data: {},
          width: 50,
          height: 60,
        },
      ]),
    ).toEqual({ x: 20, y: 30, width: 380, height: 270 })
    expect(
      getViewportForBounds(
        { x: 0, y: 0, width: 100, height: 100 },
        200,
        200,
        0.1,
        10,
        { left: 20, right: '10%', top: '10px', bottom: 30 },
      ),
    ).toEqual({ zoom: 1.6, x: 20, y: 10 })
  })
})
it('accepts custom edge ids, reports invalid endpoints and moves a reconnection to the end', () => {
  const original = { id: 'old', source: '1', target: '2', label: 'before' },
    other = { id: 'other', source: 'b', target: 'c', label: 'other' },
    messages: string[] = [],
    options = {
      getEdgeId: () => 'generated',
      onError: (id: string) => messages.push(id),
    }
  const next = { source: '3', target: '2' }
  expect(addEdge(next, [], options)[0].id).toBe('generated')
  expect(
    reconnectEdge(
      { ...original, label: 'updated' },
      next,
      [original, other],
      options,
    ),
  ).toEqual([
    other,
    {
      ...next,
      id: 'generated',
      sourceHandle: undefined,
      targetHandle: undefined,
      label: 'updated',
    },
  ])
  expect(reconnectEdge(original, next, [other], options)).toEqual([other])
  addEdge({ ...next, target: '' }, [], options)
  expect(messages).toEqual(['unknown-edge', 'missing-endpoint'])
})

it('separates node IDs from port names when generating edge IDs', () => {
  const edges = addEdge({ source: 'a', sourceHandle: 'out', target: 'b' }, [])
  const both = addEdge({ source: 'aout', target: 'b' }, edges)
  expect(new Set(both.map((edge) => edge.id)).size).toBe(2)
})
