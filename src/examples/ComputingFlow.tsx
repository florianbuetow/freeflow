import { useEffect } from 'react'
import {
  Background,
  Controls,
  Handle,
  Position,
  Freeflow,
  addEdge,
  useNodesState,
  useEdgesState,
  useNodeConnections,
  useNodesData,
  useFreeflow,
  type Node,
  type NodeProps,
  type Edge,
} from '../freeflow/index'
type TextNode = Node<
  { label: string; text: string },
  'text' | 'uppercase' | 'result'
>
const seed: TextNode[] = [
  {
    id: 'subject',
    type: 'text',
    position: { x: 10, y: 15 },
    width: 155,
    height: 82,
    data: { label: 'First text', text: 'hello' },
  },
  {
    id: 'ending',
    type: 'text',
    position: { x: 10, y: 165 },
    width: 155,
    height: 82,
    data: { label: 'Second text', text: 'world' },
  },
  {
    id: 'upper',
    type: 'uppercase',
    position: { x: 260, y: 15 },
    width: 155,
    height: 82,
    data: { label: 'Uppercase', text: '' },
  },
  {
    id: 'result',
    type: 'result',
    position: { x: 515, y: 105 },
    width: 175,
    height: 82,
    data: { label: 'Result', text: '' },
  },
]
const connections: Edge[] = [
  { id: 'one-upper', source: 'subject', target: 'upper' },
  { id: 'upper-result', source: 'upper', target: 'result' },
  { id: 'two-result', source: 'ending', target: 'result' },
]
function Text({ id, data }: NodeProps<TextNode>) {
  const api = useFreeflow<TextNode>()
  return (
    <label className="cf-block">
      {data.label}
      <input
        aria-label={data.label}
        value={data.text}
        onChange={(e) => api.updateNodeData(id, { text: e.target.value })}
      />
      <Handle position={Position.Right} type="source" />
    </label>
  )
}
function Output({ id, data, type }: NodeProps<TextNode>) {
  const api = useFreeflow<TextNode>(),
    connections = useNodeConnections({ id, handleType: 'target' }),
    sources = useNodesData<TextNode>(connections.map((c) => c.source)),
    value = sources.map((n) => n.data.text).join(' ')
  const output = type === 'uppercase' ? value.toUpperCase() : value
  useEffect(() => {
    if (data.text !== output) api.updateNodeData(id, { text: output })
  }, [id, data.text, output, api])
  return (
    <div className="cf-block">
      <Handle position={Position.Left} type="target" />
      <strong>{data.label}</strong>
      <output aria-label={data.label + ' value'}>{output}</output>
      {type === 'uppercase' && (
        <Handle position={Position.Right} type="source" />
      )}
    </div>
  )
}
const types = { text: Text, uppercase: Output, result: Output }
export default function ComputingFlow() {
  const [nodes, , onNodesChange] = useNodesState(seed),
    [edges, setEdges, onEdgesChange] = useEdgesState(connections)
  return (
    <div className="computing-flow">
      <Freeflow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={types}
        fitView
        onConnect={(c) => setEdges((old) => addEdge(c, old))}
        isValidConnection={(c) =>
          c.source !== c.target &&
          !(nodes.find((n) => n.id === c.source)?.type === 'result')
        }
      >
        <Controls />
        <Background />
      </Freeflow>
    </div>
  )
}
