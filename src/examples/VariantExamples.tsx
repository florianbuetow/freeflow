import { useEffect, useState } from 'react'
import {
  Freeflow,
  Background,
  Controls,
  NodeToolbar,
  Position,
  Handle,
  useFreeflow,
  useNodesState,
  useEdgesState,
  addEdge,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
} from '../freeflow/index'
const base: Node[] = [
  {
    id: 'one',
    position: { x: 60, y: 70 },
    data: { label: 'Source' },
    width: 150,
    height: 58,
    selected: true,
    sourcePosition: Position.Right,
  },
  {
    id: 'two',
    position: { x: 330, y: 140 },
    data: { label: 'Destination' },
    width: 150,
    height: 58,
    targetPosition: Position.Left,
  },
]
function ToolbarNode({ id, data }: NodeProps) {
  const api = useFreeflow()
  return (
    <>
      <NodeToolbar position={Position.Top}>
        <button
          onClick={() =>
            api.updateNodeData(id, { label: String(data.label) + ' ✓' })
          }
        >
          Mark complete
        </button>
        <button onClick={() => void api.deleteElements({ nodes: [{ id }] })}>
          Delete node
        </button>
      </NodeToolbar>
      <Handle type="target" position={Position.Left} />
      <strong>{String(data.label)}</strong>
      <Handle type="source" position={Position.Right} />
    </>
  )
}
const types = { toolbar: ToolbarNode }
type Mode =
  | 'toolbar'
  | 'update'
  | 'events'
  | 'touch'
  | 'base'
  | 'dark'
  | 'tailwind'
  | 'turbo'
  | 'subflow'
  | 'horizontal'
function makeNodes(mode: Mode): Node[] {
  if (mode === 'subflow')
    return [
      {
        id: 'group',
        type: 'group',
        position: { x: 30, y: 20 },
        data: { label: 'Group' },
        width: 260,
        height: 190,
      },
      {
        ...base[0],
        id: 'child',
        parentId: 'group',
        extent: 'parent',
        position: { x: 45, y: 65 },
        data: { label: 'Child node' },
      },
      { ...base[1], position: { x: 380, y: 100 } },
    ]
  return base.map((n) => ({
    ...n,
    type: mode === 'toolbar' ? 'toolbar' : n.type,
    className:
      mode === 'tailwind'
        ? 'variant-tailwind bg-violet-100'
        : 'variant-' + mode,
  }))
}
export default function VariantExamples({ mode }: { mode: Mode }) {
  const [nodes, setNodes, onNodesChange] = useNodesState(makeNodes(mode)),
    [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
      mode === 'events' || mode === 'touch'
        ? []
        : [
            {
              id: 'line',
              source: mode === 'subflow' ? 'child' : 'one',
              target: 'two',
              animated: mode === 'turbo',
              markerEnd: { type: MarkerType.ArrowClosed },
            },
          ],
    )
  const [events, setEvents] = useState<string[]>([]),
    [theme, setTheme] = useState<'dark' | 'light' | 'system'>(
      mode === 'dark' ? 'dark' : 'light',
    )
  const [systemDark, setSystemDark] = useState(false)
  useEffect(() => {
    if (theme !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => setSystemDark(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [theme])
  const colorMode = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme
  const log = (msg: string) => setEvents((old) => [msg, ...old].slice(0, 12))
  const [targetId, setTargetId] = useState('two')
  const selectedNode = nodes.find((n) => n.selected)
  const activeNode =
    selectedNode ?? nodes.find((n) => n.id === targetId) ?? nodes[0]
  function update(value: Partial<Node>) {
    if (!activeNode) return
    setTargetId(activeNode.id)
    setNodes((old) =>
      old.map((n) => (n.id === activeNode.id ? { ...n, ...value } : n)),
    )
  }
  return (
    <div className={'stacked-demo variant-demo ' + colorMode}>
      {mode === 'update' && activeNode && (
        <div className="style-controls">
          <label>
            Label
            <input
              value={String(activeNode.data.label)}
              onChange={(e) =>
                update({ data: { ...activeNode.data, label: e.target.value } })
              }
            />
          </label>
          <label>
            Node color
            <input
              type="color"
              value={String(activeNode.style?.backgroundColor ?? '#ffffff')}
              onChange={(e) =>
                update({
                  style: {
                    ...activeNode.style,
                    backgroundColor: e.target.value,
                  },
                })
              }
            />
          </label>
          <label>
            Border color
            <input
              type="color"
              value={String(activeNode.style?.borderColor ?? '#94a3b8')}
              onChange={(e) =>
                update({
                  style: {
                    ...activeNode.style,
                    borderColor: e.target.value,
                    borderWidth: activeNode.style?.borderWidth ?? 2,
                    borderStyle: activeNode.style?.borderStyle ?? 'solid',
                  },
                })
              }
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!activeNode.hidden}
              onChange={(e) => update({ hidden: e.target.checked })}
            />
            Hide node
          </label>
        </div>
      )}
      {mode === 'dark' && (
        <label>
          Color mode
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as typeof theme)}
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
            <option value="system">System</option>
          </select>
        </label>
      )}
      <div className="example-canvas">
        <Freeflow
          nodes={nodes}
          edges={edges}
          fitView
          forceColorMode={colorMode}
          nodeTypes={types}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          connectOnClick
          onConnectStart={(_, p) => log('Started from ' + p.nodeId)}
          onConnect={(c) => {
            setEdges((old) => addEdge(c, old))
            log('Connected ' + c.source + ' to ' + c.target)
          }}
          onConnectEnd={() => log('Connection ended')}
          onReconnect={(edge, c) => {
            setEdges((old) =>
              old.map((e) => (e.id === edge.id ? { ...e, ...c } : e)),
            )
            log('Reconnected ' + edge.id)
          }}
        >
          <Background />
          <Controls />
        </Freeflow>
      </div>
      {(mode === 'events' || mode === 'touch') && (
        <div>
          <output>
            {edges.length} {edges.length === 1 ? 'connection' : 'connections'}
          </output>
          <ol aria-label="Connection events">
            {events.map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
