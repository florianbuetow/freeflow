import { describe, expect, it } from 'vitest'
import { exportSvg } from './imageExport'
import type { Graph } from '../freeflow/canvas/model'

const graph: Graph = {
  nodes: [
    {
      id: 'start',
      label: 'Start & review',
      kind: 'trigger',
      x: 20,
      y: 40,
      width: 140,
      height: 56,
      color: '#9c76ce',
    },
    {
      id: 'decision',
      label: 'Approved?',
      kind: 'condition',
      x: 280,
      y: 20,
      width: 160,
      height: 120,
      color: '#c49540',
    },
  ],
  edges: [
    {
      id: 'start-decision',
      source: 'start',
      target: 'decision',
      label: 'continue',
      type: 'bezier',
    },
  ],
}

describe('exportSvg', () => {
  it('renders nodes, edges, and escaped text into a complete SVG', () => {
    const svg = exportSvg(graph)

    expect(svg).toContain('<svg')
    expect(svg).toContain('data-node-id="start"')
    expect(svg).toContain('data-edge-id="start-decision"')
    expect(svg).toContain('Start &amp; review')
    expect(svg).toContain('<polygon')
    expect(svg).toContain('marker-end="url(#freeflow-arrow)"')
  })

  it('renders supplied edit points as a polyline', () => {
    const svg = exportSvg({
      ...graph,
      edges: [
        { ...graph.edges[0], type: 'straight', points: [{ x: 220, y: 160 }] },
      ],
    })

    expect(svg).toContain('M 160 68 L 220 160 L 280 80')
  })

  it('rejects edge references to missing nodes', () => {
    expect(() =>
      exportSvg({
        ...graph,
        edges: [{ ...graph.edges[0], target: 'missing' }],
      }),
    ).toThrow('must connect existing nodes')
  })

  it('rejects values that could escape an SVG attribute', () => {
    expect(() =>
      exportSvg({
        ...graph,
        nodes: [
          { ...graph.nodes[0], color: 'red" onclick="alert(1)' },
          graph.nodes[1],
        ],
      }),
    ).toThrow('nodes[0].color must be a CSS color literal')
  })
})
it('renders normalized strokes and real flowchart silhouettes into exported coordinates', () => {
  const diagram = {
    nodes: [
      {
        ...graph.nodes[0],
        kind: 'drawing',
        stroke: [
          { x: 0, y: 0.5 },
          { x: 1, y: 1 },
        ],
      },
      { ...graph.nodes[1], kind: 'shape-hexagon' },
    ],
    edges: [],
  }
  const doc = new DOMParser().parseFromString(
    exportSvg(diagram),
    'image/svg+xml',
  )
  expect(
    doc.querySelector('path[data-node-id="start"]')?.getAttribute('d'),
  ).toMatch(/^M [\d. -]+ L .* Z$/)
  expect(doc.querySelector('[data-node-id="decision"] svg path')).not.toBeNull()
})
