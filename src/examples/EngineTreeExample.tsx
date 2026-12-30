import { useEffect, useRef, useState } from 'react'
import Canvas, { type CanvasHandle } from '../freeflow/canvas/Canvas'
import { ConnectorButton } from '../freeflow/canvas/ConnectorButton'
import type { FlowNode, Graph } from '../freeflow/canvas/model'
import { layoutWithEngine, type LayoutDirection } from '../layout/engines'

const seed: Graph = {
  nodes: [
    {
      id: 'root',
      label: 'API gateway',
      kind: 'input',
      x: 20,
      y: 120,
      width: 170,
      height: 74,
      color: '#b59bdd',
    },
    {
      id: 'auth',
      label: 'Authentication',
      kind: 'process',
      x: 300,
      y: 30,
      width: 190,
      height: 74,
      color: '#91add0',
    },
    {
      id: 'orders',
      label: 'Orders',
      kind: 'process',
      x: 300,
      y: 220,
      width: 190,
      height: 92,
      color: '#89bcae',
    },
    {
      id: 'db',
      label: 'Database',
      kind: 'output',
      x: 620,
      y: 120,
      width: 180,
      height: 82,
      color: '#d1a96c',
    },
  ],
  edges: [
    {
      id: 'root-auth',
      source: 'root',
      target: 'auth',
      label: 'identity',
      type: 'step',
      freeflow: { sourceHandle: 'auth', targetHandle: 'request' },
    },
    {
      id: 'root-orders',
      source: 'root',
      target: 'orders',
      label: 'orders',
      type: 'step',
      freeflow: { sourceHandle: 'orders', targetHandle: 'request' },
    },
    {
      id: 'auth-db',
      source: 'auth',
      target: 'db',
      label: 'read',
      type: 'step',
      freeflow: { sourceHandle: 'db', targetHandle: 'read' },
    },
    {
      id: 'orders-db',
      source: 'orders',
      target: 'db',
      label: 'write',
      type: 'step',
      freeflow: { sourceHandle: 'db', targetHandle: 'write' },
    },
  ],
}

function handles(graph: Graph): CanvasHandle[] {
  return graph.nodes.flatMap((node) => {
    const source = graph.edges
      .filter((edge) => edge.source === node.id)
      .map((edge) => String(edge.freeflow?.sourceHandle))
    const target = graph.edges
      .filter((edge) => edge.target === node.id)
      .map((edge) => String(edge.freeflow?.targetHandle))
    const side = (ids: string[], type: 'source' | 'target'): CanvasHandle[] =>
      [...new Set(ids)].map((id, index, list) => ({
        nodeId: node.id,
        id,
        type,
        position: type === 'source' ? 'right' : 'left',
        x: type === 'source' ? node.x + node.width : node.x,
        y: node.y + ((index + 1) * node.height) / (list.length + 1),
      }))
    return [...side(source, 'source'), ...side(target, 'target')]
  })
}

export default function EngineTreeExample({
  engine,
  multipleHandles = false,
}: {
  engine: 'dagre' | 'elk'
  multipleHandles?: boolean
}) {
  const [direction, setDirection] = useState<LayoutDirection>('left-to-right')
  const [graph, setGraph] = useState(seed)
  const [fitViewNodes, setFitViewNodes] = useState<FlowNode[] | undefined>()
  const [selection, setSelection] = useState<string[]>([])
  const [status, setStatus] = useState('Arranging')
  const request = useRef(0)
  useEffect(() => {
    const id = ++request.current
    void layoutWithEngine(seed, {
      engine,
      direction,
      nodeGap: 46,
      rankGap: 92,
      origin: { x: 40, y: 40 },
    }).then(
      (next) => {
        if (request.current !== id) return
        setGraph(next)
        setFitViewNodes(next.nodes)
        setStatus('Layout complete')
      },
      (error: unknown) => {
        if (request.current !== id) return
        setStatus(error instanceof Error ? error.message : 'Layout failed')
      },
    )
    return () => {
      request.current += 1
    }
  }, [direction, engine])
  const customHandles = multipleHandles ? handles(graph) : []
  return (
    <div className="hierarchy-demo">
      <div className="pointer-note">
        <label>
          Direction{' '}
          <select
            value={direction}
            onChange={(event) => {
              setStatus('Arranging')
              setDirection(event.target.value as LayoutDirection)
            }}
          >
            <option value="left-to-right">Right</option>
            <option value="top-to-bottom">Down</option>
            <option value="right-to-left">Left</option>
            <option value="bottom-to-top">Up</option>
          </select>
        </label>
        <output aria-live="polite">{status}</output>
      </div>
      <div>
        <Canvas
          graph={graph}
          fitViewNodes={fitViewNodes}
          onChange={setGraph}
          selection={selection}
          onSelect={setSelection}
          tool="select"
          panOnDrag
          selectionOnDrag={false}
          snap={false}
          minZoom={0.05}
          showMiniMap={false}
          contextMenu={false}
          handles={customHandles}
          customHandleNodeIds={
            multipleHandles ? graph.nodes.map((node) => node.id) : []
          }
          edgeHandles={Object.fromEntries(
            graph.edges.map((edge) => [
              edge.id,
              {
                sourceHandle:
                  typeof edge.freeflow?.sourceHandle === 'string'
                    ? edge.freeflow.sourceHandle
                    : null,
                targetHandle:
                  typeof edge.freeflow?.targetHandle === 'string'
                    ? edge.freeflow.targetHandle
                    : null,
              },
            ]),
          )}
          renderNode={(node) => (
            <div className="ports-node">
              <strong>{node.label}</strong>
              <small>
                {multipleHandles
                  ? `${customHandles.filter((handle) => handle.nodeId === node.id).length} named ports`
                  : engine === 'dagre'
                    ? 'Dagre tree'
                    : 'ELK layered tree'}
              </small>
              {customHandles
                .filter((handle) => handle.nodeId === node.id)
                .map((handle) => (
                  <ConnectorButton
                    key={`${handle.type}-${handle.id}`}
                    type="button"
                    className="flow-handle"
                    data-flow-handle=""
                    data-node-id={node.id}
                    data-handle-id={handle.id ?? ''}
                    data-handle-type={handle.type}
                    data-handle-position={handle.position}
                    aria-label={`${handle.type} ${handle.id} on ${node.label}`}
                    style={{
                      position: 'absolute',
                      left: handle.x - node.x,
                      top: handle.y - node.y,
                      transform: 'translate(-50%, -50%)',
                    }}
                  />
                ))}
            </div>
          )}
        />
      </div>
    </div>
  )
}
