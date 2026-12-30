import { useState } from 'react'
import Canvas, { type Viewport } from '../freeflow/canvas/Canvas'
import { NodeResizeControl, type ResizeParams } from '../freeflow/index'
import type { FlowNode, Graph } from '../freeflow/canvas/model'

const nodes: FlowNode[] = [
  {
    id: 'brief',
    label: 'Release brief',
    kind: 'input',
    x: 140,
    y: 170,
    width: 200,
    height: 100,
    color: '#687db1',
  },
  {
    id: 'quality',
    label: 'Quality review',
    kind: 'process',
    x: 540,
    y: 50,
    width: 180,
    height: 110,
    color: '#a45d60',
  },
  {
    id: 'deploy',
    label: 'Deploy window',
    kind: 'process',
    x: 540,
    y: 350,
    width: 180,
    height: 110,
    color: '#4f8e83',
  },
  {
    id: 'monitor',
    label: 'Monitor release',
    kind: 'output',
    x: 160,
    y: 610,
    width: 240,
    height: 90,
    color: '#5d8068',
  },
  {
    id: 'rollback',
    label: 'Rollback plan',
    kind: 'process',
    x: 760,
    y: 210,
    width: 170,
    height: 120,
    color: '#9a744d',
  },
  {
    id: 'launch',
    label: 'Launch checklist',
    kind: 'group',
    x: 270,
    y: 340,
    width: 230,
    height: 190,
    color: '#a19ab7',
  },
  {
    id: 'signoff',
    label: 'Owner sign-off',
    kind: 'process',
    x: 300,
    y: 400,
    width: 170,
    height: 70,
    color: '#756994',
    parentId: 'launch',
  },
]
const initialGraph: Graph = { nodes, edges: [] }
const handleMinimum = 48

function nearestResizeLine(
  start: number,
  size: number,
  candidates: number[],
  radius: number,
) {
  let closest: { size: number; line: number; distance: number } | undefined
  for (const fraction of [1, 0.5]) {
    for (const line of candidates) {
      const distance = Math.abs(line - (start + size * fraction))
      const aligned = (line - start) / fraction
      if (
        aligned >= handleMinimum &&
        distance <= radius &&
        (!closest || distance < closest.distance)
      ) {
        closest = { size: aligned, line, distance }
      }
    }
  }
  return closest
}

export function HelperLinesDemo() {
  const [graph, setGraph] = useState(initialGraph)
  const [selection, select] = useState<string[]>([])
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 })
  const [lines, setLines] = useState<{ x?: number; y?: number }>({})

  const snapResize = (id: string, box: ResizeParams) => {
    const peers = graph.nodes.filter(
      (node) => node.id !== id && node.kind !== 'group' && node.parentId !== id,
    )
    const radius = 6 / viewport.zoom
    const horizontal = nearestResizeLine(
      box.x,
      box.width,
      peers.flatMap(({ x, width }) => [x, x + width / 2, x + width]),
      radius,
    )
    const vertical = nearestResizeLine(
      box.y,
      box.height,
      peers.flatMap(({ y, height }) => [y, y + height / 2, y + height]),
      radius,
    )
    setLines({ x: horizontal?.line, y: vertical?.line })
    if (!horizontal && !vertical) return
    setGraph((current) => ({
      ...current,
      nodes: current.nodes.map((node) =>
        node.id === id
          ? {
              ...node,
              width: horizontal?.size ?? box.width,
              height: vertical?.size ?? box.height,
            }
          : node,
      ),
    }))
  }

  return (
    <section className="graph-demo" aria-label="Alignment Guides demo">
      <div className="graph-demo__toolbar">
        <p>
          Drag a node, or select it and resize it, to align it with nearby
          nodes.
        </p>
      </div>
      <div className="graph-stage graph-stage--helper">
        <Canvas
          graph={graph}
          onChange={setGraph}
          selection={selection}
          onSelect={select}
          tool="select"
          panOnDrag
          selectionOnDrag={false}
          snap={false}
          alignmentGuides
          showMiniMap={false}
          showNodeResizeControls={false}
          onViewportChange={setViewport}
          renderNode={(node) => (
            <>
              <strong>{node.label}</strong>
              {selection.includes(node.id) && (
                <NodeResizeControl
                  nodeId={node.id}
                  minWidth={handleMinimum}
                  minHeight={handleMinimum}
                  aria-label={`Resize ${node.label}`}
                  onResize={(_, box) => snapResize(node.id, box)}
                  onResizeEnd={() => setLines({})}
                />
              )}
            </>
          )}
        />
        {lines.x !== undefined && (
          <div
            aria-hidden="true"
            className="flow-guide flow-guide--vertical graph-resize-guide"
            style={{ left: viewport.x + viewport.zoom * lines.x }}
          />
        )}
        {lines.y !== undefined && (
          <div
            aria-hidden="true"
            className="flow-guide flow-guide--horizontal graph-resize-guide"
            style={{ top: viewport.y + viewport.zoom * lines.y }}
          />
        )}
      </div>
    </section>
  )
}
