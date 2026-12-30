import { useState } from 'react'
import Canvas from '../freeflow/canvas/Canvas'
import {
  createEdge,
  createNode,
  deleteElements,
  type FlowNode,
  type Graph,
} from '../freeflow/canvas/model'
import { useAnimatedLayout } from '../editor/useAnimatedLayout'
import { layoutWithD3Hierarchy } from '../layout/engines'
import { insertTreeNode, verticalTreeHandles } from './graphAlgorithms'

const start: FlowNode = {
  id: 'start',
  label: 'Start',
  kind: 'workflow',
  x: 0,
  y: 0,
  width: 160,
  height: 46,
  color: '#6366f1',
}

function appendChild(
  graph: Graph,
  parent: FlowNode,
  kind: string,
  label: string,
) {
  const { graph: withChild, node } = createNode(graph, {
    id: crypto.randomUUID(),
    kind,
    label,
    width: start.width,
    height: start.height,
    x: parent.x,
    y: parent.y + 150,
    color: start.color,
  })
  return {
    node,
    graph: createEdge(withChild, {
      label: '',
      source: parent.id,
      target: node.id,
      type: 'bezier',
    }).graph,
  }
}

function appendPlaceholder(graph: Graph, parent: FlowNode) {
  return appendChild(
    graph,
    parent,
    'placeholder',
    `Placeholder after ${parent.label}`,
  ).graph
}

function arrange(graph: Graph) {
  return layoutWithD3Hierarchy(graph, {
    direction: 'top-to-bottom',
    nodeGap: 40,
    rankGap: 104,
    origin: { x: 0, y: 0 },
  })
}

function nextLabel(graph: Graph) {
  return `Step ${graph.nodes.filter((node) => node.kind === 'workflow').length + 1}`
}

export function DynamicLayoutDemo() {
  const [graph, setGraph] = useState(() =>
    arrange(appendPlaceholder({ nodes: [start], edges: [] }, start)),
  )
  const { frame, animate } = useAnimatedLayout()
  const shown = frame?.target === graph ? frame.graph : graph

  function update(next: Graph) {
    const arranged = arrange(next)
    animate(shown, arranged)
    setGraph(arranged)
  }

  function activate(node: FlowNode) {
    const label = nextLabel(graph)
    if (node.kind === 'placeholder') {
      const step = { ...node, kind: 'workflow', label }
      update(
        appendPlaceholder(
          {
            ...graph,
            nodes: graph.nodes.map((item) =>
              item.id === node.id ? step : item,
            ),
          },
          step,
        ),
      )
      return
    }

    const children = new Set(
      graph.edges
        .filter((edge) => edge.source === node.id)
        .map((edge) => edge.target),
    )
    const placeholder = graph.nodes.find(
      (item) => item.kind === 'placeholder' && children.has(item.id),
    )
    const remaining = placeholder
      ? deleteElements(graph, [placeholder.id])
      : graph
    const { graph: withChild, node: child } = appendChild(
      remaining,
      node,
      'workflow',
      label,
    )
    update(appendPlaceholder(withChild, child))
  }

  function insert(edgeId: string) {
    const inserted = insertTreeNode(graph, edgeId, {
      label: nextLabel(graph),
      kind: 'workflow',
      width: start.width,
      height: start.height,
      color: start.color,
    })
    update(inserted)
  }

  const byId = new Map(shown.nodes.map((node) => [node.id, node]))
  return (
    <section className="graph-demo" aria-label="Incremental Tree Layout demo">
      <div className="graph-demo__toolbar">
        <p>
          Click a step or its placeholder to grow the tree. Use the plus on a
          connection to insert a step.
        </p>
      </div>
      <div className="graph-stage graph-dynamic-layout">
        <Canvas
          graph={shown}
          fitViewNodes={graph.nodes}
          onChange={setGraph}
          selection={[]}
          onSelect={() => undefined}
          tool="select"
          panOnDrag
          selectionOnDrag={false}
          snap={false}
          contextMenu={false}
          deleteKeyCode={null}
          showMiniMap={false}
          handles={verticalTreeHandles(shown.nodes)}
          isNodeDraggable={() => false}
          isNodeConnectable={() => false}
          isNodeSelectable={() => false}
          isEdgeSelectable={() => false}
          renderNode={(node) => (
            <button
              type="button"
              className="graph-dynamic-layout__node"
              aria-label={
                node.kind === 'placeholder'
                  ? `Convert ${node.label.toLowerCase()} to a step`
                  : `${node.label}, Add child`
              }
              onClick={() => activate(node)}
            >
              {node.kind === 'placeholder' ? '+' : node.label}
            </button>
          )}
          renderEdge={(edge, geometry) => {
            const source = byId.get(edge.source)
            const target = byId.get(edge.target)
            if (!source || !target)
              throw new Error(`Missing endpoints for ${edge.id}`)
            return (
              <>
                <path
                  className="graph-edge freeflow__edge-path"
                  d={geometry.path}
                  strokeDasharray={
                    target.kind === 'placeholder' ? '5 5' : undefined
                  }
                />
                {target.kind === 'workflow' && (
                  <foreignObject
                    x={geometry.labelX - 12}
                    y={geometry.labelY - 12}
                    width="24"
                    height="24"
                  >
                    <button
                      type="button"
                      className="graph-edge__insert"
                      aria-label={`Insert step between ${source.label} and ${target.label}`}
                      onClick={() => insert(edge.id)}
                    >
                      +
                    </button>
                  </foreignObject>
                )}
              </>
            )
          }}
        />
      </div>
    </section>
  )
}
