import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import Canvas from '../freeflow/canvas/Canvas'
import { readDocument, freeflowDocument } from './documentFile'
import { importedCanvas } from './importedCanvas'
import { branchView } from './branches'
import type { Graph } from '../freeflow/canvas/model'
it('restores named handles and permissions, preserving handle IDs when reconnecting', () => {
  const vp = { x: 0, y: 0, zoom: 1 },
    node = {
      id: 'a',
      position: { x: 0, y: 0 },
      data: { label: 'Custom' },
      handles: [
        {
          type: 'source',
          id: 'out',
          x: 10,
          y: 15,
          width: 8,
          height: 8,
          position: 'top',
        },
      ],
      draggable: false,
      selectable: false,
      deletable: false,
      style: { color: 'blue' },
    }
  const graph = readDocument(
    JSON.stringify({
      nodes: [
        node,
        {
          id: 'b',
          position: { x: 200, y: 40 },
          data: { label: 'Other' },
          targetPosition: 'left',
        },
        { id: 'hidden', position: { x: 300, y: 40 }, data: {}, hidden: true },
      ],
      edges: [
        {
          id: 'one',
          source: 'a',
          target: 'b',
          animated: true,
          label: 'Relation',
          sourceHandle: 'out',
          markerEnd: { type: 'arrowclosed', color: 'red' },
          style: { stroke: 'red' },
        },
      ],
      viewport: vp,
    }),
  ).graph
  const change = vi.fn<(g: Graph) => void>(),
    view = branchView(graph, new Set()),
    adapter = importedCanvas(view, change)
  render(
    <Canvas
      {...adapter.options}
      graph={view}
      onChange={change}
      selection={[]}
      onSelect={vi.fn()}
      tool="select"
      snap={false}
      renderNode={adapter.renderNode}
      renderEdge={adapter.renderEdge}
    />,
  )
  expect(
    screen.getByRole('button', { name: 'source out on Custom' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Relation')).toBeInTheDocument()
  expect(screen.queryByText('hidden')).toBeNull()
  expect(adapter.options.isNodeDraggable?.('a')).toBe(false)
  expect(adapter.options.isNodeDeletable?.('a')).toBe(false)
  adapter.options.onHandleConnect?.({
    source: 'a',
    sourceHandle: 'out',
    target: 'b',
    targetHandle: null,
  })
  expect(change).not.toHaveBeenCalled()
  adapter.options.onHandleReconnect?.('one', {
    source: 'b',
    sourceHandle: null,
    target: 'a',
    targetHandle: 'new',
  })
  const saved = freeflowDocument(change.mock.calls[0][0], vp)
  expect(saved.edges[0]).toMatchObject({
    source: 'b',
    target: 'a',
    targetHandle: 'new',
    markerEnd: { color: 'red' },
  })
})
