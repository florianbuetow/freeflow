import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { ShapeLibrary } from '../editor/ShapeLibrary'
import { shapePath } from '../editor/shapes'
import {
  Freeflow,
  Handle,
  Controls,
  Background,
  NodeResizer,
  NodeToolbar,
  MiniMap,
  addEdge,
  useFreeflow,
  useNodesState,
  useNodesData,
  useEdgesState,
  type Node,
  type Edge,
  type NodeProps,
  type MiniMapNodeProps,
  type FreeflowInstance,
} from '../freeflow/index'
const colors = {
  ocean: '#5b8def',
  coral: '#ef476f',
  sun: '#ffd166',
  meadow: '#70c1b3',
  lilac: '#a88beb',
  clay: '#d9985f',
}
type Shape = Node<{ kind: string; label: string; color: string }>
function make(
  id: string,
  kind: string,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  label = '',
): Shape {
  return {
    id,
    type: 'shape',
    position: { x, y },
    width,
    height,
    data: { kind, label, color },
  }
}
const nodes = [
  make(
    'signal',
    'round-rectangle',
    -320,
    20,
    150,
    64,
    colors.ocean,
    'Signal received',
  ),
  make('triage', 'diamond', -80, 0, 100, 100, colors.coral, 'Triage'),
  make('runbook', 'document', 180, -110, 140, 75, colors.ocean, 'Runbook'),
  {
    ...make(
      'evidence',
      'cylinder',
      -50,
      190,
      110,
      90,
      colors.sun,
      'Evidence cache',
    ),
    selected: true,
  },
  make(
    'contain',
    'arrow-rectangle',
    220,
    80,
    155,
    70,
    colors.lilac,
    'Contain incident',
  ),
  make(
    'notify',
    'parallelogram',
    190,
    230,
    145,
    70,
    colors.meadow,
    'Notify owners',
  ),
  make('verify', 'hexagon', 480, 50, 130, 75, colors.clay, 'Verify recovery'),
  make(
    'metrics',
    'rectangle',
    470,
    200,
    130,
    90,
    colors.ocean,
    'Service metrics',
  ),
  make('escalate', 'triangle', -300, 220, 100, 95, colors.coral, 'Escalate'),
  make(
    'recovery',
    'stadium',
    460,
    360,
    160,
    70,
    colors.meadow,
    'Recovery window',
  ),
  make('follow-up', 'plus', 190, 370, 90, 90, colors.sun, 'Follow-up action'),
  make('archive', 'circle', -80, 400, 88, 88, colors.lilac, 'Archive record'),
]
const edges: Edge[] = [
  ['signal', 'right', 'triage', 'left'],
  ['triage', 'right', 'runbook', 'left'],
  ['triage', 'bottom', 'evidence', 'top'],
  ['triage', 'left', 'escalate', 'top'],
  ['runbook', 'bottom', 'contain', 'top'],
  ['evidence', 'right', 'contain', 'left'],
  ['contain', 'right', 'verify', 'left'],
  ['contain', 'bottom', 'notify', 'top'],
  ['notify', 'right', 'metrics', 'left'],
  ['verify', 'bottom', 'metrics', 'top'],
  ['metrics', 'bottom', 'recovery', 'top'],
  ['escalate', 'bottom', 'archive', 'top'],
  ['archive', 'right', 'follow-up', 'left'],
  ['follow-up', 'right', 'recovery', 'left'],
].map(([source, sourceHandle, target, targetHandle]) => ({
  id: source + '-' + target,
  source,
  target,
  sourceHandle,
  targetHandle,
  type: 'smoothstep',
  markerEnd: { type: 'arrowclosed', color: '#718096', width: 7, height: 7 },
}))
function ShapeSilhouette({ kind, color }: Shape['data']) {
  const geometry = shapePath('shape-' + kind)
  if (!geometry) throw new Error('Unknown shape ' + kind)
  const [outline, rim] = geometry.split(/(?<=Z)(?=M)/)
  return (
    <>
      <path
        d={outline}
        fill={color}
        stroke={color}
        strokeWidth={2}
        fillOpacity={0.8}
        vectorEffect="non-scaling-stroke"
      />
      {rim && (
        <path
          d={rim}
          fill="none"
          stroke={color}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </>
  )
}
function ShapeMiniMapNode({ id, x, y, width, height }: MiniMapNodeProps) {
  const shape = useNodesData<Shape>(id)
  if (!shape) return null
  return (
    <svg
      x={x}
      y={y}
      width={width}
      height={height}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      data-minimap-shape={id}
    >
      <ShapeSilhouette {...shape.data} />
    </svg>
  )
}
const ShapeEditing = createContext<{
  editingId: string | null
  setEditingId: (id: string | null) => void
}>({ editingId: null, setEditingId: () => {} })

function ShapeNode({ id, data, selected }: NodeProps<Shape>) {
  const api = useFreeflow<Shape>()
  const { editingId, setEditingId } = useContext(ShapeEditing)
  const editing = editingId === id
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!editing) return
    const frame = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [editing])
  return (
    <div
      className="editable-shape"
      onDoubleClick={(event) => {
        event.stopPropagation()
        setEditingId(id)
      }}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-label={data.label || data.kind}
      >
        <ShapeSilhouette {...data} />
      </svg>
      {editing ? (
        <input
          ref={inputRef}
          aria-label={'Label for shape ' + id}
          className="nodrag"
          placeholder={data.kind}
          value={data.label}
          onBlur={() => setEditingId(null)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === 'Escape')
              setEditingId(null)
          }}
          onChange={(event) =>
            api.updateNodeData(id, { label: event.target.value })
          }
        />
      ) : (
        <span className="editable-shape__label">{data.label || data.kind}</span>
      )}
      {(['top', 'right', 'bottom', 'left'] as const).map((position) => (
        <Handle
          key={position}
          id={position}
          type="source"
          position={position}
        />
      ))}
      <NodeResizer isVisible={selected} minWidth={40} minHeight={30} />
      <NodeToolbar isVisible={selected}>
        <div className="shape-colors">
          {Object.values(colors).map((color) => (
            <button
              type="button"
              key={color}
              style={{ background: color }}
              aria-label={'Set shape color ' + color}
              aria-pressed={data.color === color}
              onClick={() => api.updateNodeData(id, { color })}
            />
          ))}
          <input
            type="color"
            aria-label="Shape color"
            value={data.color}
            onChange={(event) =>
              api.updateNodeData(id, { color: event.target.value })
            }
          />
        </div>
      </NodeToolbar>
    </div>
  )
}
const nodeTypes = { shape: ShapeNode }
export function ShapesDemo() {
  const [items, setItems, onNodesChange] = useNodesState(nodes),
    [links, setLinks, onEdgesChange] = useEdgesState(edges),
    [editingId, setEditingId] = useState<string | null>(null)
  const instance = useRef<FreeflowInstance<Shape, Edge> | null>(null)
  const add = (kind: string, x: number, y: number) => {
    if (!shapePath(kind)) throw new Error('Unknown shape ' + kind)
    const node = make(
      crypto.randomUUID(),
      kind.slice(6),
      x,
      y,
      120,
      80,
      colors.meadow,
      'New shape',
    )
    setItems((all) => [
      ...all.map((n) => ({ ...n, selected: false })),
      { ...node, selected: true },
    ])
  }
  return (
    <section className="graph-demo">
      <div className="graph-demo__toolbar">
        <ShapeLibrary initiallyOpen onAdd={(kind) => add(kind, -315, 421)} />
      </div>
      <div
        className="graph-stage shape-stage"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const kind = e.dataTransfer.getData('application/freeflow-kind')
          if (!kind || !instance.current) return
          e.preventDefault()
          const p = instance.current.screenToFlowPosition({
            x: e.clientX,
            y: e.clientY,
          })
          add(kind, p.x, p.y)
        }}
      >
        <ShapeEditing.Provider value={{ editingId, setEditingId }}>
          <Freeflow
            nodes={items}
            edges={links}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onInit={(api) => {
              instance.current = api
            }}
            onNodeDoubleClick={(event, node) => {
              event.preventDefault()
              setEditingId(node.id)
            }}
            onConnect={(c) => setLinks((current) => addEdge(c, current))}
            connectionMode="loose"
            fitView
          >
            <Background />
            <Controls />
            <MiniMap
              ariaLabel="Shape minimap"
              nodeComponent={ShapeMiniMapNode}
            />
          </Freeflow>
        </ShapeEditing.Provider>
      </div>
    </section>
  )
}
