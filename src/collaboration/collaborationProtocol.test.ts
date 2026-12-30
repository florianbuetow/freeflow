import { describe, expect, it } from 'vitest'
import {
  applyGraphPatch,
  diffGraph,
  parseGraphPatch,
  patchIsEmpty,
  stampGraphPatch,
} from './collaborationProtocol'
import type { Graph } from '../freeflow/canvas/model'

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
      color: '#ffffff',
    },
    {
      id: 'b',
      label: 'B',
      kind: 'output',
      x: 200,
      y: 0,
      width: 100,
      height: 60,
      color: '#eeeeee',
    },
  ],
  edges: [
    {
      id: 'ab',
      source: 'a',
      target: 'b',
      label: 'Next',
      type: 'bezier',
    },
  ],
}

describe('collaboration protocol', () => {
  it('creates and atomically applies per-entity graph changes', () => {
    const next: Graph = {
      nodes: [
        { ...graph.nodes[0], x: 40 },
        {
          id: 'c',
          label: 'C',
          kind: 'process',
          x: 400,
          y: 0,
          width: 100,
          height: 60,
          color: '#dddddd',
        },
      ],
      edges: [],
    }
    const patch = diffGraph(graph, next)
    expect(patch.nodes.remove).toEqual(['b'])
    expect(patch.edges.remove).toEqual(['ab'])
    expect(applyGraphPatch(graph, patch)).toEqual(next)
    expect(patchIsEmpty(diffGraph(next, next))).toBe(true)
  })

  it('rejects malformed patches and dangling graph results', () => {
    expect(() => parseGraphPatch({ nodes: {}, edges: {} })).toThrow(/upsert/)
    const patch = parseGraphPatch({
      nodes: { upsert: [], remove: ['b'] },
      edges: { upsert: [], remove: [] },
    })
    expect(() => applyGraphPatch(graph, patch)).toThrow(/unknown node/)
  })

  it('merges different fields on one entity without reverting remote state', () => {
    const moved = {
      ...graph,
      nodes: [{ ...graph.nodes[0], x: 90 }, graph.nodes[1]],
    }
    const renamed = {
      ...graph,
      nodes: [{ ...graph.nodes[0], label: 'Renamed' }, graph.nodes[1]],
    }
    const merged = applyGraphPatch(
      applyGraphPatch(graph, diffGraph(graph, moved)),
      diffGraph(graph, renamed),
    )
    expect(merged.nodes[0]).toMatchObject({ x: 90, label: 'Renamed' })
  })

  it.each([
    {
      nodes: {
        upsert: [graph.nodes[0], graph.nodes[0]],
        remove: [],
      },
      edges: { upsert: [], remove: [] },
    },
    {
      nodes: { upsert: [graph.nodes[0]], remove: ['a'] },
      edges: { upsert: [], remove: [] },
    },
    {
      nodes: {
        upsert: [graph.nodes[0]],
        remove: [],
        fields: { missing: ['label'] },
      },
      edges: { upsert: [], remove: [] },
    },
    {
      nodes: {
        upsert: [graph.nodes[0]],
        remove: [],
        fields: { a: ['__proto__'] },
      },
      edges: { upsert: [], remove: [] },
    },
  ])('rejects ambiguous or unsafe field patches', (value) => {
    expect(() => parseGraphPatch(value)).toThrow()
  })

  it('round-trips stamped patches and rejects missing or forged version keys', () => {
    const changed = {
      ...graph,
      nodes: [{ ...graph.nodes[0], label: 'Stamped' }, graph.nodes[1]],
    }
    const stamped = stampGraphPatch(diffGraph(graph, changed), {
      counter: 4,
      clientId: 'client-a',
    })
    expect(parseGraphPatch(JSON.parse(JSON.stringify(stamped)))).toEqual(
      stamped,
    )
    const versions = { ...stamped.versions }
    delete versions[Object.keys(versions)[0]]
    expect(() => parseGraphPatch({ ...stamped, versions })).toThrow(
      'do not match changed fields',
    )
  })
})
