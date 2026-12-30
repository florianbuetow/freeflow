import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Freeflow, FreeflowProvider, type Edge, type Node } from './index'

function Harness({
  initialNodes,
  initialEdges,
}: {
  initialNodes: Node[]
  initialEdges: Edge[]
}) {
  const [nodes, setNodes] = useState(initialNodes)
  const [edges, setEdges] = useState(initialEdges)
  return (
    <FreeflowProvider>
      <div style={{ width: 800, height: 600 }}>
        <Freeflow
          nodes={nodes}
          edges={edges}
          onNodesChange={(changes) =>
            setNodes((current) => changes.applyTo(current))
          }
          onEdgesChange={(changes) =>
            setEdges((current) => changes.applyTo(current))
          }
        />
      </div>
      <output data-testid="state">{JSON.stringify({ nodes, edges })}</output>
    </FreeflowProvider>
  )
}

function readState(): { nodes: Node[]; edges: Edge[] } {
  return JSON.parse(screen.getByTestId('state').textContent ?? '{}') as {
    nodes: Node[]
    edges: Edge[]
  }
}

describe('Freeflow context menus', () => {
  it('deletes a node via right-click context menu', () => {
    render(
      <Harness
        initialNodes={[
          { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Alpha' } },
          { id: 'b', position: { x: 300, y: 0 }, data: { label: 'Beta' } },
        ]}
        initialEdges={[{ id: 'e1', source: 'a', target: 'b' }]}
      />,
    )

    fireEvent.contextMenu(
      screen.getByRole('button', { name: 'Select Alpha node' }),
    )
    const menu = screen.getByRole('menu', { name: 'node actions' })
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }))

    const state = readState()
    expect(state.nodes.map((n) => n.id)).toEqual(['b'])
    expect(state.edges).toEqual([])
  })

  it('edits node label on double-click and styles fill/border via right-click menu', () => {
    render(
      <Harness
        initialNodes={[
          { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Alpha' } },
        ]}
        initialEdges={[]}
      />,
    )

    const nodeButton = screen.getByRole('button', { name: 'Select Alpha node' })
    fireEvent.click(nodeButton)
    expect(screen.queryByRole('textbox', { name: 'Edit a label' })).toBeNull()

    fireEvent.dblClick(nodeButton)
    const input = screen.getByRole('textbox', { name: 'Edit a label' })
    fireEvent.change(input, { target: { value: 'Renamed' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(readState().nodes[0].data.label).toBe('Renamed')

    fireEvent.contextMenu(
      screen.getByRole('button', { name: 'Select Renamed node' }),
    )
    const menu = screen.getByRole('menu', { name: 'node actions' })
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Fill Blue' }))
    expect(readState().nodes[0].style?.backgroundColor).toBe('#dbeafe')

    fireEvent.contextMenu(
      screen.getByRole('button', { name: 'Select Renamed node' }),
    )
    fireEvent.click(
      within(screen.getByRole('menu', { name: 'node actions' })).getByRole(
        'menuitem',
        { name: 'Dashed border' },
      ),
    )
    expect(readState().nodes[0].style?.borderStyle).toBe('dashed')
  })

  it('changes edge line style, arrow direction, and arrow tips via right-click context menu with dividers and SVG icons', () => {
    render(
      <Harness
        initialNodes={[
          { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Alpha' } },
          { id: 'b', position: { x: 300, y: 0 }, data: { label: 'Beta' } },
        ]}
        initialEdges={[{ id: 'e1', source: 'a', target: 'b' }]}
      />,
    )

    const edgeHit = document.querySelector('.freeflow__edge-interaction')!
    expect(edgeHit).not.toBeNull()

    fireEvent.contextMenu(edgeHit)
    const edgeMenu = screen.getByRole('menu', { name: 'edge actions' })
    expect(
      within(edgeMenu).getAllByRole('separator').length,
    ).toBeGreaterThanOrEqual(2)
    expect(edgeMenu.querySelectorAll('svg').length).toBe(10)
    fireEvent.click(
      within(edgeMenu).getByRole('menuitem', { name: 'Dotted line' }),
    )
    expect(readState().edges[0].style?.strokeDasharray).toBe('2 4')

    fireEvent.contextMenu(edgeHit)
    fireEvent.click(
      within(screen.getByRole('menu', { name: 'edge actions' })).getByRole(
        'menuitem',
        { name: 'Both ways (↔)' },
      ),
    )
    const both = readState().edges[0]
    expect(both.markerStart).toEqual(
      expect.objectContaining({ type: 'arrowclosed' }),
    )
    expect(both.markerEnd).toEqual(
      expect.objectContaining({ type: 'arrowclosed' }),
    )

    fireEvent.contextMenu(edgeHit)
    fireEvent.click(
      within(screen.getByRole('menu', { name: 'edge actions' })).getByRole(
        'menuitem',
        { name: 'Open arrow' },
      ),
    )
    const open = readState().edges[0]
    expect(open.markerStart).toEqual(expect.objectContaining({ type: 'arrow' }))
    expect(open.markerEnd).toEqual(expect.objectContaining({ type: 'arrow' }))

    fireEvent.contextMenu(edgeHit)
    fireEvent.click(
      within(screen.getByRole('menu', { name: 'edge actions' })).getByRole(
        'menuitem',
        { name: 'Backward (←)' },
      ),
    )
    const backward = readState().edges[0]
    expect(backward.markerStart).toEqual(
      expect.objectContaining({ type: 'arrow' }),
    )
    expect(backward.markerEnd).toBeUndefined()
  })

  it('auto-arranges overlapping resized nodes via right-click on the canvas', async () => {
    render(
      <Harness
        initialNodes={[
          {
            id: 'a',
            position: { x: 0, y: 0 },
            width: 300,
            height: 200,
            data: { label: 'Resized A' },
          },
          {
            id: 'b',
            position: { x: 50, y: 20 },
            width: 300,
            height: 200,
            data: { label: 'Resized B' },
          },
        ]}
        initialEdges={[{ id: 'e1', source: 'a', target: 'b' }]}
      />,
    )

    const pane = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.contextMenu(pane)
    const menu = screen.getByRole('menu', { name: 'pane actions' })
    fireEvent.click(
      within(menu).getByRole('menuitem', { name: 'Auto arrange' }),
    )

    await waitFor(() => {
      const [a, b] = readState().nodes
      const separatedX =
        a.position.x + 300 <= b.position.x || b.position.x + 300 <= a.position.x
      const separatedY =
        a.position.y + 200 <= b.position.y || b.position.y + 200 <= a.position.y
      expect(separatedX || separatedY).toBe(true)
    })
  })
})
