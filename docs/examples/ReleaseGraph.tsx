import {
  Freeflow,
  Background,
  Controls,
  addEdge,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
} from 'freeflow'
import 'freeflow/style.css'

const tasks: Node[] = [
  {
    id: 'brief',
    type: 'input',
    position: { x: 0, y: 80 },
    data: { label: 'Brief' },
  },
  { id: 'build', position: { x: 240, y: 0 }, data: { label: 'Build' } },
  {
    id: 'ship',
    type: 'output',
    position: { x: 480, y: 80 },
    data: { label: 'Ship' },
  },
]
const links: Edge[] = [{ id: 'brief-build', source: 'brief', target: 'build' }]

export function ReleaseGraph() {
  const [nodes, , onNodesChange] = useNodesState(tasks)
  const [edges, setEdges, onEdgesChange] = useEdgesState(links)
  return (
    <div style={{ height: 420 }}>
      <Freeflow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={(link) => setEdges((current) => addEdge(link, current))}
        fitView
      >
        <Background />
        <Controls />
      </Freeflow>
    </div>
  )
}
