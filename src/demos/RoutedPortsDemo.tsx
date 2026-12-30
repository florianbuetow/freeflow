import { useState } from 'react'
import Canvas from '../freeflow/canvas/Canvas'
import { importedCanvas } from '../editor/importedCanvas'
import type { Graph } from '../freeflow/canvas/model'
import { routedPortsFit, routedPortsGraph } from './routedPortsGraph'
import { useLibavoidRoutes } from './useLibavoidRoutes'
export function RoutedPortsDemo() {
  const [graph, setGraph] = useState(routedPortsGraph),
    [selection, select] = useState<string[]>([])
  const routes = useLibavoidRoutes(graph)
  const change = (next: Graph) =>
    setGraph({
      ...next,
      edges: next.edges.map((e) =>
        e.type === 'step' ? e : { ...e, type: 'step' },
      ),
    })
  const imported = importedCanvas(graph, change)
  return (
    <section
      className="graph-stage"
      aria-label="Edge routing demo"
      data-routing={routes ? 'libavoid' : 'loading'}
    >
      <Canvas
        {...imported.options}
        graph={graph}
        onChange={change}
        selection={selection}
        onSelect={select}
        tool="select"
        panOnDrag
        selectionOnDrag={false}
        snap={false}
        renderNode={imported.renderNode}
        resolveEdgeGeometry={(edge, geometry) => {
          const route = routes?.get(edge.id)
          return {
            ...geometry,
            ...(route
              ? {
                  path: route.path,
                  labelX: route.labelX,
                  labelY: route.labelY,
                }
              : {}),
          }
        }}
        renderEdge={imported.renderEdge}
        fitView
        fitViewNodes={routedPortsFit}
        fitViewMaxZoom={1.5}
        showMiniMap={false}
      />
    </section>
  )
}
