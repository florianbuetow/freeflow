import { expect, it } from 'vitest'
import { freeflowDocument, readDocument, readViewport } from './documentFile'
import { importGraph, groupNodes } from '../freeflow/canvas/model'
import { getTemplate } from './templates'
it('converts between relative subflow positions and workspace coordinates', () => {
  const graph = groupNodes(
      getTemplate('product-release'),
      ['idea', 'research'],
      'Discovery',
      '#eeeeee',
    ).graph,
    viewport = { x: -72, y: 23, zoom: 0.8 }
  const saved = freeflowDocument(graph, viewport)
  const restored = readDocument(JSON.stringify(saved))
  expect(freeflowDocument(restored.graph, viewport)).toEqual(saved)
  expect(restored.viewport).toEqual(viewport)
  expect(readDocument(JSON.stringify(graph)).graph).toEqual(graph)
})
it('reports malformed graphs and cyclic parents before restoring a document', () => {
  expect(() => readDocument('[]')).toThrow()
  expect(() => readViewport({ x: 1, y: 2, zoom: 0 })).toThrow()
  const n = {
    id: 'a',
    position: { x: 0, y: 0 },
    parentId: 'a',
    data: { label: 'Loop' },
  }
  expect(() => readDocument(JSON.stringify({ nodes: [n], edges: [] }))).toThrow(
    'cycle',
  )
})

it('round trips custom application data, handle geometry, visual state and interaction options', () => {
  const viewport = { x: 22, y: -40, zoom: 1.75 }
  const file = {
    viewport,
    nodes: [
      {
        id: 'group',
        type: 'group',
        position: { x: 200, y: 120 },
        width: 200,
        height: 100,
        origin: [0.5, 0.5],
        data: { title: '原稿' },
        hidden: false,
        zIndex: 2,
        style: { border: '2px solid teal' },
      },
      {
        id: 'text',
        type: 'specialized',
        position: { x: 20, y: 30 },
        parentId: 'group',
        origin: [1, 0.5],
        data: { label: 42, options: { values: ['a', 'b'] }, stroke: 'text' },
        measured: { width: 80, height: 40 },
        sourcePosition: 'bottom',
        targetPosition: 'top',
        handles: [
          { id: 'one', type: 'source', position: 'bottom', x: 10, y: 15 },
        ],
        extent: 'parent',
        draggable: false,
        selected: true,
        dragHandle: '.title',
        style: { color: 'green' },
      },
      {
        id: 'end',
        position: { x: 500, y: 160 },
        data: { nested: null },
        hidden: true,
      },
    ],
    edges: [
      {
        id: 'e',
        source: 'text',
        target: 'end',
        sourceHandle: 'one',
        targetHandle: 'two',
        label: 7,
        type: 'smoothstep',
        markerEnd: { type: 'arrowclosed', color: 'red' },
        data: { amount: 4 },
        animated: true,
        reconnectable: false,
      },
    ],
  }
  const restored = readDocument(JSON.stringify(file))
  expect(freeflowDocument(restored.graph, viewport)).toEqual(file)
  const local = importGraph(JSON.parse(JSON.stringify(restored.graph)))
  local.nodes[1].label = 'Edited'
  local.nodes[1].x += 20
  const changed = freeflowDocument(local, viewport)
  expect(changed.nodes[1]).toEqual({
    ...file.nodes[1],
    position: { x: 40, y: 30 },
    data: { ...file.nodes[1].data, label: 'Edited' },
  })
})
it('preserves independent edge identity and selection when an edge and a node share an ID', () => {
  const viewport = { x: 0, y: 0, zoom: 1 },
    nodes = [
      { id: 'a', data: {}, position: { x: 0, y: 0 } },
      { id: 'b', data: {}, position: { x: 150, y: 0 } },
    ]
  const file = {
    nodes,
    edges: [{ id: 'a', source: 'a', target: 'b' }],
    viewport,
  }
  const { graph } = readDocument(JSON.stringify(file))
  expect(graph.edges[0].id).not.toBe('a')
  expect(freeflowDocument(graph, viewport)).toEqual(file)
  const selected = freeflowDocument(
    graph,
    viewport,
    new Set([graph.edges[0].id]),
  )
  expect(selected.edges[0].selected).toBe(true)
  expect(selected.nodes[0].selected).toBeUndefined()
})
