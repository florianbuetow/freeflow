import { useState } from 'react'
import {
  Freeflow,
  Background,
  Controls,
  Position,
  useNodesState,
  useEdgesState,
  addEdge,
  MarkerType,
  useFreeflow,
  useNodes,
  type Node,
  type Edge,
  type NodeProps,
  type ConnectionLineComponentProps,
} from '../freeflow/index'
type Mode = 'easy' | 'line' | 'types' | 'overlap'
function EasyNode({ data, id, isConnectable }: NodeProps) {
  return (
    <div className="easy-card">
      <strong className="easy-drag">Move {String(data.label)}</strong>
      <button
        type="button"
        className="easy-connect-surface"
        disabled={!isConnectable}
        data-flow-handle=""
        data-node-id={id}
        data-handle-id="surface"
        data-handle-position={Position.Right}
        data-handle-type="source"
        aria-label={'Connect ' + id}
      >
        Connect
      </button>
    </div>
  )
}
function CollisionNode({ data, id }: NodeProps) {
  const nodes = useNodes(),
    api = useFreeflow()
  const nearby = api
    .getIntersectingNodes({ id }, true, nodes)
    .map((n) => String(n.data.label))
  return (
    <div className={'overlap-card' + (nearby.length ? ' overlaps' : '')}>
      <strong>{String(data.label)}</strong>
      <output>
        {nearby.length ? 'Intersects ' + nearby.join(', ') : 'No intersection'}
      </output>
    </div>
  )
}
function ConnectionLine({
  fromX,
  fromY,
  toX,
  toY,
}: ConnectionLineComponentProps) {
  return (
    <g className="custom-preview">
      <path
        fill="none"
        stroke="#a85577"
        strokeDasharray="5 3"
        strokeWidth={3}
        d={`M${fromX} ${fromY} Q${(fromX + toX) / 2} ${toY - 50} ${toX} ${toY}`}
      />
      <circle
        className="ff-connector"
        cx={toX}
        cy={toY}
        r={4}
        fill="#f3c2d2"
        stroke="#823855"
      />
    </g>
  )
}
const nodeTypes = { easy: EasyNode, overlap: CollisionNode }
const styles = ['default', 'straight', 'step', 'smoothstep', 'simplebezier']
function initial(mode: Mode) {
  const nodes: Node[] = [],
    edges: Edge[] = []
  const count = mode === 'types' ? styles.length : 1
  for (let n = 0; n < count; n++) {
    const type =
      mode === 'easy' ? 'easy' : mode === 'overlap' ? 'overlap' : 'default'
    nodes.push(
      {
        id: 's' + n,
        type,
        data: { label: mode === 'types' ? styles[n] : 'Source' },
        position: { x: 20, y: 25 + n * 115 },
        width: 145,
        height: 65,
        sourcePosition: Position.Right,
        dragHandle: mode === 'easy' ? '.easy-drag' : undefined,
      },
      {
        id: 't' + n,
        type,
        data: { label: mode === 'types' ? 'Target ' + (n + 1) : 'Target' },
        position: { x: mode === 'overlap' ? 100 : 350, y: 60 + n * 115 },
        width: 145,
        height: 65,
        targetPosition: Position.Left,
        dragHandle: mode === 'easy' ? '.easy-drag' : undefined,
      },
    )
    if (mode === 'line') {
      nodes.push(
        {
          id: 't1',
          type,
          data: { label: 'Target 2' },
          position: { x: 350, y: 155 },
          width: 145,
          height: 65,
          targetPosition: Position.Left,
        },
        {
          id: 't2',
          type,
          data: { label: 'Target 3' },
          position: { x: 350, y: 250 },
          width: 145,
          height: 65,
          targetPosition: Position.Left,
        },
      )
    }
    if (mode === 'types')
      edges.push({
        id: 'edge' + n,
        source: 's' + n,
        target: 't' + n,
        type: styles[n],
        markerEnd: { type: MarkerType.ArrowClosed },
      })
  }
  return { nodes, edges }
}
export default function ConnectionPatterns({ mode }: { mode: Mode }) {
  const [seed] = useState(() => initial(mode)),
    [nodes, , onNodesChange] = useNodesState(seed.nodes),
    [edges, setEdges, onEdgesChange] = useEdgesState(seed.edges)
  return (
    <div className="example-canvas">
      <Freeflow
        nodes={nodes}
        edges={edges}
        fitView
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        connectionMode={mode === 'easy' ? 'loose' : 'strict'}
        connectionLineComponent={mode === 'line' ? ConnectionLine : undefined}
        onConnect={(c) =>
          setEdges((prev) =>
            mode === 'line'
              ? [
                  ...prev,
                  {
                    id: crypto.randomUUID(),
                    source: c.source,
                    target: c.target,
                    sourceHandle: c.sourceHandle ?? undefined,
                    targetHandle: c.targetHandle ?? undefined,
                  },
                ]
              : addEdge(c, prev),
          )
        }
      >
        <Background />
        <Controls />
      </Freeflow>
    </div>
  )
}
