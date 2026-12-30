import { useCallback, useMemo, useState } from 'react'
import {
  addEdge,
  Background,
  Controls,
  Handle,
  Panel,
  Position,
  Freeflow,
  type Connection,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from '../freeflow/index'
import {
  BaseNode,
  BaseNodeContent,
  BaseNodeHeader,
  BaseNodeHeaderTitle,
} from '../ui/baseNode'
import {
  collapseSubflow,
  expandSubflow,
  hasUncontrolledCycle,
  isTypedPortCompatible,
  pruneOrphanedPortEdges,
  type PortType,
} from '../ui/graphPrimitives'
import {
  CollapsibleNode,
  DynamicPortList,
  ScopedPortal,
  ScopedPortalProvider,
  StickyNoteNode,
  TypedHandle,
} from '../ui/primitives'
import '../ui/styles.css'

// Typed color-coded handles

interface TypedCanvasNodeData extends Record<string, unknown> {
  label: string
  role: 'source' | 'target'
  ports: Array<{ id: string; label: string; portType: PortType }>
  selectedSource: { id: string; portType: PortType } | null
  onSelectPort: (
    role: 'source' | 'target',
    id: string,
    portType: PortType,
  ) => void
}

function TypedCanvasNode({ data }: NodeProps<Node<TypedCanvasNodeData>>) {
  return (
    <BaseNode className="ff-demo-node-card">
      <BaseNodeHeader>
        <BaseNodeHeaderTitle>{data.label}</BaseNodeHeaderTitle>
      </BaseNodeHeader>
      <BaseNodeContent>
        {data.ports.map((port) => {
          const isTarget = data.role === 'target'
          const compatible =
            isTarget && data.selectedSource
              ? isTypedPortCompatible(data.selectedSource.portType, [
                  port.portType,
                ])
              : false
          const incompatible =
            isTarget && data.selectedSource ? !compatible : false
          return (
            <div key={port.id} style={{ position: 'relative' }}>
              <TypedHandle
                id={port.id}
                type={data.role}
                position={isTarget ? Position.Left : Position.Right}
                portType={port.portType}
                label={port.label}
                selected={!isTarget && data.selectedSource?.id === port.id}
                compatible={compatible}
                incompatible={incompatible}
                onSelect={(clickedId, clickedType) =>
                  data.onSelectPort(data.role, clickedId, clickedType)
                }
              />
            </div>
          )
        })}
      </BaseNodeContent>
    </BaseNode>
  )
}

const TYPED_NODE_TYPES = { typedNode: TypedCanvasNode }

function TypedPortsCanvasDemo() {
  const [selectedSource, setSelectedSource] = useState<{
    id: string
    portType: PortType
  } | null>({ id: 'out-text', portType: 'text' })
  const [notice, setNotice] = useState(
    'Selected Reply text (text) — compatible targets highlighted.',
  )
  const [edges, setEdges] = useState<Edge[]>([
    {
      id: 'te-1',
      source: 'src',
      sourceHandle: 'out-text',
      target: 'dst',
      targetHandle: 'in-text',
    },
  ])

  const handleSelectPort = useCallback(
    (role: 'source' | 'target', id: string, portType: PortType) => {
      if (role === 'source') {
        setSelectedSource({ id, portType })
        setNotice(
          `Selected ${id} (${portType}) — compatible targets highlighted.`,
        )
        return
      }
      if (!selectedSource) return
      if (isTypedPortCompatible(selectedSource.portType, [portType])) {
        setEdges((prev) =>
          addEdge(
            {
              source: 'src',
              sourceHandle: selectedSource.id,
              target: 'dst',
              targetHandle: id,
            },
            prev,
          ),
        )
        setNotice(`Connected ${selectedSource.id} → ${id}.`)
      } else {
        setNotice(
          `Blocked incompatible connection ${selectedSource.portType} → ${portType}.`,
        )
      }
    },
    [selectedSource],
  )

  const nodes = useMemo<Node<TypedCanvasNodeData>[]>(
    () => [
      {
        id: 'src',
        type: 'typedNode',
        position: { x: 20, y: 40 },
        style: { width: 224, height: 184 },
        data: {
          label: 'Source outputs',
          role: 'source',
          ports: [
            { id: 'out-text', label: 'Reply text', portType: 'text' },
            { id: 'out-json', label: 'Parsed JSON', portType: 'json' },
            { id: 'out-model', label: 'LLM client', portType: 'model' },
            { id: 'out-error', label: 'Failure route', portType: 'error' },
          ],
          selectedSource,
          onSelectPort: handleSelectPort,
        },
      },
      {
        id: 'dst',
        type: 'typedNode',
        position: { x: 310, y: 40 },
        style: { width: 224, height: 184 },
        data: {
          label: 'Target inputs',
          role: 'target',
          ports: [
            { id: 'in-text', label: 'Prompt input', portType: 'text' },
            { id: 'in-json', label: 'Payload', portType: 'json' },
            { id: 'in-any', label: 'Logger (any)', portType: 'any' },
            { id: 'in-error', label: 'Error handler', portType: 'error' },
          ],
          selectedSource,
          onSelectPort: handleSelectPort,
        },
      },
    ],
    [handleSelectPort, selectedSource],
  )

  return (
    <div className="ff-demo-canvas-wrap">
      <Freeflow
        nodes={nodes}
        edges={edges}
        nodeTypes={TYPED_NODE_TYPES}
        onEdgesChange={(changes: EdgeChangeset) =>
          setEdges((prev) => changes.applyTo(prev))
        }
        onConnect={(connection: Connection) =>
          setEdges((prev) => addEdge(connection, prev))
        }
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
      >
        <Background />
        <Controls />
        <Panel position="top-left">
          <output className="ff-demo-pill">{notice}</output>
        </Panel>
      </Freeflow>
    </div>
  )
}

// Loop & self-connecting edges

function LoopEdgesDemo() {
  const [allowLoop, setAllowLoop] = useState(true)
  const [nodes, setNodes] = useState<Node[]>([
    {
      id: 'loop',
      position: { x: 24, y: 86 },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      data: { label: 'Loop (item)' },
    },
    {
      id: 'body',
      position: { x: 280, y: 20 },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      data: { label: 'Process item' },
    },
    {
      id: 'done',
      position: { x: 280, y: 150 },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      data: { label: 'Done output' },
    },
  ])
  const edges: Edge[] = [
    { id: 'e1', source: 'loop', target: 'body' },
    {
      id: 'e-loop',
      source: 'body',
      target: 'loop',
      animated: allowLoop,
      label: allowLoop ? 'loop feedback' : 'cycle (blocked)',
      style: {
        stroke: allowLoop ? '#4f46e5' : '#dc2626',
        strokeDasharray: '6 4',
      },
    },
    { id: 'e2', source: 'loop', target: 'done', label: 'done' },
  ]
  const uncontrolled = hasUncontrolledCycle(
    nodes,
    edges,
    allowLoop ? new Set(['e-loop']) : new Set(),
  )

  return (
    <div className="ff-demo-canvas-wrap">
      <Freeflow
        nodes={nodes}
        edges={edges}
        onNodesChange={(changes: NodeChangeset) =>
          setNodes((prev) => changes.applyTo(prev))
        }
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
      >
        <Background />
        <Controls />
        <Panel position="top-left">
          <output className="ff-demo-pill">
            Cycle guard:{' '}
            {uncontrolled
              ? 'Blocked (uncontrolled cycle)'
              : 'Valid (explicit loop edge)'}
          </output>
        </Panel>
        <Panel position="top-right">
          <button
            type="button"
            className="ff-demo-btn"
            onClick={() => setAllowLoop((v) => !v)}
          >
            {allowLoop ? 'Treat feedback as normal edge' : 'Mark as loop edge'}
          </button>
        </Panel>
      </Freeflow>
    </div>
  )
}

// Sticky notes

interface NoteCanvasData extends Record<string, unknown> {
  text: string
  color: string
  onUpdate: (id: string, patch: { text?: string; color?: string }) => void
}

function StickyNoteCanvasWrapper({
  id,
  data,
}: NodeProps<Node<NoteCanvasData>>) {
  return (
    <StickyNoteNode
      text={data.text}
      color={data.color}
      onChangeText={(text) => data.onUpdate(id, { text })}
      onChangeColor={(color) => data.onUpdate(id, { color })}
    />
  )
}

const NOTE_NODE_TYPES = { sticky: StickyNoteCanvasWrapper }

function StickyNotesCanvasDemo() {
  const [notes, setNotes] = useState([
    {
      id: 'n1',
      x: 24,
      y: 28,
      text: 'SLA: Requests over 32 GPUs require capacity lead sign-off.',
      color: '#fef3c7',
    },
    {
      id: 'n2',
      x: 270,
      y: 40,
      text: 'Dark slate switches text color automatically for WCAG contrast.',
      color: '#1e293b',
    },
  ])

  const updateNote = useCallback(
    (id: string, patch: { text?: string; color?: string }) => {
      setNotes((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      )
    },
    [],
  )

  const nodes = useMemo<Node<NoteCanvasData>[]>(
    () =>
      notes.map((n) => ({
        id: n.id,
        type: 'sticky',
        position: { x: n.x, y: n.y },
        style: { width: 220, height: 126 },
        connectable: false,
        data: { text: n.text, color: n.color, onUpdate: updateNote },
      })),
    [notes, updateNote],
  )

  return (
    <div className="ff-demo-canvas-wrap">
      <Freeflow
        nodes={nodes}
        edges={[]}
        nodeTypes={NOTE_NODE_TYPES}
        onNodesChange={(changes: NodeChangeset<Node<NoteCanvasData>>) => {
          const updated = changes.applyTo(nodes)
          setNotes((prev) =>
            prev.map((item) => {
              const moved = updated.find((u) => u.id === item.id)
              return moved
                ? { ...item, x: moved.position.x, y: moved.position.y }
                : item
            }),
          )
        }}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
      >
        <Background />
        <Controls />
        <Panel position="top-right">
          <button
            type="button"
            className="ff-demo-btn"
            onClick={() =>
              setNotes((prev) => [
                ...prev,
                {
                  id: `n-${prev.length + 1}`,
                  x: 80 + prev.length * 32,
                  y: 60 + prev.length * 24,
                  text: 'New canvas note…',
                  color: '#dbeafe',
                },
              ])
            }
          >
            + Add note
          </button>
        </Panel>
      </Freeflow>
    </div>
  )
}

// Collapsible nodes preserving handles

interface CollapsibleCanvasData extends Record<string, unknown> {
  title: string
  detail: string
  collapsed: boolean
  onToggle: (id: string) => void
}

function CollapsibleCanvasWrapper({
  id,
  data,
}: NodeProps<Node<CollapsibleCanvasData>>) {
  return (
    <CollapsibleNode
      title={data.title}
      collapsed={data.collapsed}
      onToggle={() => data.onToggle(id)}
      ports={[
        { id: 'in-1', label: 'Input', direction: 'input', portType: 'json' },
        {
          id: 'out-1',
          label: 'Success',
          direction: 'output',
          portType: 'text',
        },
        { id: 'out-2', label: 'Error', direction: 'output', portType: 'error' },
      ]}
    >
      <p style={{ margin: 0, fontSize: 12 }}>{data.detail}</p>
      <Handle id="in-1" type="target" position={Position.Left} />
      <Handle id="out-1" type="source" position={Position.Right} />
    </CollapsibleNode>
  )
}

const COLLAPSIBLE_NODE_TYPES = { collapsible: CollapsibleCanvasWrapper }

function CollapsibleNodesCanvasDemo() {
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({
    c1: false,
    c2: true,
  })
  const toggleOne = useCallback((id: string) => {
    setCollapsedMap((prev) => ({ ...prev, [id]: !prev[id] }))
  }, [])

  const nodes = useMemo<Node<CollapsibleCanvasData>[]>(
    () => [
      {
        id: 'c1',
        type: 'collapsible',
        position: { x: 24, y: 40 },
        style: { width: 210, height: collapsedMap.c1 ? 104 : 118 },
        data: {
          title: 'Enrich order',
          detail: 'Loads customer history and computes risk score.',
          collapsed: Boolean(collapsedMap.c1),
          onToggle: toggleOne,
        },
      },
      {
        id: 'c2',
        type: 'collapsible',
        position: { x: 300, y: 40 },
        style: { width: 210, height: collapsedMap.c2 ? 104 : 118 },
        data: {
          title: 'Send reply',
          detail: 'Formats email template and dispatches confirmation.',
          collapsed: Boolean(collapsedMap.c2),
          onToggle: toggleOne,
        },
      },
    ],
    [collapsedMap, toggleOne],
  )

  const edges: Edge[] = [
    {
      id: 'ce-1',
      source: 'c1',
      sourceHandle: 'out-1',
      target: 'c2',
      targetHandle: 'in-1',
    },
  ]

  return (
    <div className="ff-demo-canvas-wrap">
      <Freeflow
        nodes={nodes}
        edges={edges}
        nodeTypes={COLLAPSIBLE_NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
      >
        <Background />
        <Controls />
        <Panel position="top-right">
          <button
            type="button"
            className="ff-demo-btn"
            onClick={() => {
              const anyExpanded = !collapsedMap.c1 || !collapsedMap.c2
              setCollapsedMap({ c1: anyExpanded, c2: anyExpanded })
            }}
          >
            Toggle all
          </button>
        </Panel>
      </Freeflow>
    </div>
  )
}

// Dynamic branch ports + orphan-edge cleanup

interface DynamicPortsCanvasData extends Record<string, unknown> {
  ports: Array<{ id: string; label: string; portType: PortType }>
  onAdd: () => void
  onRemove: (id: string) => void
}

function DynamicPortsCanvasWrapper({ data }: NodeProps) {
  const typed = data as DynamicPortsCanvasData
  return (
    <BaseNode className="ff-demo-node-card">
      <BaseNodeHeader>
        <BaseNodeHeaderTitle>Decision router</BaseNodeHeaderTitle>
      </BaseNodeHeader>
      <BaseNodeContent>
        <DynamicPortList
          items={typed.ports}
          addLabel="Add route"
          onAdd={typed.onAdd}
          onRemove={typed.onRemove}
        />
      </BaseNodeContent>
    </BaseNode>
  )
}

const DYNAMIC_PORT_TYPES = { routerNode: DynamicPortsCanvasWrapper }

function DynamicPortsCanvasDemo() {
  const [ports, setPorts] = useState([
    { id: 'approve', label: 'Approve', portType: 'json' as PortType },
    { id: 'reject', label: 'Reject', portType: 'error' as PortType },
  ])
  const [edges, setEdges] = useState<Edge[]>([
    { id: 'dp-1', source: 'router', sourceHandle: 'approve', target: 'ok' },
    { id: 'dp-2', source: 'router', sourceHandle: 'reject', target: 'err' },
  ])

  const handleAdd = useCallback(() => {
    setPorts((prev) => [
      ...prev,
      {
        id: `route-${prev.length + 1}`,
        label: `Route ${prev.length + 1}`,
        portType: 'any',
      },
    ])
  }, [])

  const handleRemove = useCallback((portId: string) => {
    setPorts((prev) => {
      const next = prev.filter((item) => item.id !== portId)
      setEdges((currEdges) =>
        pruneOrphanedPortEdges(
          currEdges,
          'router',
          new Set(next.map((item) => item.id)),
        ),
      )
      return next
    })
  }, [])

  const nodes = useMemo<Node[]>(
    () => [
      {
        id: 'router',
        type: 'routerNode',
        position: { x: 20, y: 44 },
        style: { width: 224, height: 158 },
        data: { ports, onAdd: handleAdd, onRemove: handleRemove },
      },
      {
        id: 'ok',
        position: { x: 320, y: 36 },
        targetPosition: Position.Left,
        style: { width: 164, height: 48 },
        data: { label: 'Send confirmation' },
      },
      {
        id: 'err',
        position: { x: 320, y: 136 },
        targetPosition: Position.Left,
        style: { width: 164, height: 48 },
        data: { label: 'Log rejection' },
      },
    ],
    [handleAdd, handleRemove, ports],
  )

  return (
    <div className="ff-demo-canvas-wrap">
      <Freeflow
        nodes={nodes}
        edges={edges}
        nodeTypes={DYNAMIC_PORT_TYPES}
        onConnect={(connection: Connection) =>
          setEdges((prev) => addEdge(connection, prev))
        }
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
      >
        <Background />
        <Controls />
        <Panel position="top-left">
          <output className="ff-demo-pill">
            {ports.length} dynamic ports · {edges.length} connected edges
          </output>
        </Panel>
      </Freeflow>
    </div>
  )
}

// Subflow collapse & expand

function SubflowCollapseCanvasDemo() {
  const [graph, setGraph] = useState<{
    nodes: Node[]
    edges: Edge[]
    grouped: boolean
  }>({
    nodes: [
      { id: 'a', position: { x: 20, y: 60 }, data: { label: 'Trigger' } },
      { id: 'b', position: { x: 170, y: 20 }, data: { label: 'Fetch order' } },
      {
        id: 'c',
        position: { x: 170, y: 110 },
        data: { label: 'Check policy' },
      },
      { id: 'd', position: { x: 340, y: 60 }, data: { label: 'Notify user' } },
    ],
    edges: [
      { id: 'sf-1', source: 'a', target: 'b' },
      { id: 'sf-2', source: 'b', target: 'c' },
      { id: 'sf-3', source: 'c', target: 'd' },
    ],
    grouped: false,
  })

  return (
    <div className="ff-demo-canvas-wrap">
      <Freeflow
        nodes={graph.nodes}
        edges={graph.edges}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
      >
        <Background />
        <Controls />
        <Panel position="top-right">
          <button
            type="button"
            className="ff-demo-btn"
            onClick={() => {
              if (!graph.grouped) {
                const next = collapseSubflow({
                  nodes: graph.nodes,
                  edges: graph.edges,
                  selectedIds: new Set(['b', 'c']),
                  subflowId: 'sub-verify',
                  label: 'Subflow: Verify order (2 nodes)',
                })
                setGraph({
                  nodes: next.nodes.map((n) =>
                    n.id === 'sub-verify' ? { ...n, type: 'default' } : n,
                  ),
                  edges: next.edges,
                  grouped: true,
                })
              } else {
                const next = expandSubflow({
                  nodes: graph.nodes,
                  edges: graph.edges,
                  subflowId: 'sub-verify',
                })
                setGraph({ ...next, grouped: false })
              }
            }}
          >
            {graph.grouped ? 'Expand subflow' : 'Collapse 2 nodes into subflow'}
          </button>
        </Panel>
      </Freeflow>
    </div>
  )
}

// Multi-output switching & inline Visualize node

interface MultiOutAgentData extends Record<string, unknown> {
  selectedOutput: 'json' | 'text' | 'table'
  onSelect: (next: 'json' | 'text' | 'table') => void
}

function MultiOutAgentNode({ data }: NodeProps) {
  const typed = data as MultiOutAgentData
  return (
    <BaseNode className="ff-demo-node-card">
      <BaseNodeHeader>
        <BaseNodeHeaderTitle>AI Agent (multi-output)</BaseNodeHeaderTitle>
      </BaseNodeHeader>
      <BaseNodeContent>
        <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>
          Active output port
          <select
            className="nodrag"
            aria-label="Active output port"
            value={typed.selectedOutput}
            onChange={(event) =>
              typed.onSelect(event.target.value as 'json' | 'text' | 'table')
            }
          >
            <option value="json">Structured JSON (out:json)</option>
            <option value="text">Text Response (out:text)</option>
            <option value="table">Summary Rows (out:table)</option>
          </select>
        </label>
        <Handle
          id={typed.selectedOutput}
          type="source"
          position={Position.Right}
        />
      </BaseNodeContent>
    </BaseNode>
  )
}

interface VisualizeCardNodeData extends Record<string, unknown> {
  selectedOutput: 'json' | 'text' | 'table'
}

function InlineVisualizeCanvasNode({ data }: NodeProps) {
  const typed = data as VisualizeCardNodeData
  const payload =
    typed.selectedOutput === 'json'
      ? { requestedGpus: 12, approved: true, region: 'eu-central-1' }
      : typed.selectedOutput === 'text'
        ? 'Approved 12 GPUs for request REQ-7104.'
        : [
            { field: 'Request', value: 'REQ-7104' },
            { field: 'GPUs', value: '12' },
          ]

  return (
    <BaseNode className="ff-demo-node-card">
      <Handle id="in" type="target" position={Position.Left} />
      <BaseNodeHeader>
        <BaseNodeHeaderTitle>Inline Visualize node</BaseNodeHeaderTitle>
      </BaseNodeHeader>
      <BaseNodeContent>
        <pre className="ff-demo-pre">
          {typeof payload === 'string'
            ? payload
            : JSON.stringify(payload, null, 2)}
        </pre>
      </BaseNodeContent>
    </BaseNode>
  )
}

const MULTI_OUT_NODE_TYPES = {
  multiOutAgent: MultiOutAgentNode,
  inlineVisualize: InlineVisualizeCanvasNode,
}

function MultiOutputVisualizeDemo() {
  const [selectedOutput, setSelectedOutput] = useState<
    'json' | 'text' | 'table'
  >('json')
  const nodes = useMemo<Node[]>(
    () => [
      {
        id: 'agent',
        type: 'multiOutAgent',
        position: { x: 20, y: 40 },
        style: { width: 220, height: 112 },
        data: { selectedOutput, onSelect: setSelectedOutput },
      },
      {
        id: 'viz',
        type: 'inlineVisualize',
        position: { x: 310, y: 24 },
        style: { width: 230, height: 150 },
        data: { selectedOutput },
      },
    ],
    [selectedOutput],
  )
  const edges: Edge[] = [
    {
      id: 'mo-1',
      source: 'agent',
      sourceHandle: selectedOutput,
      target: 'viz',
      targetHandle: 'in',
      label: `out:${selectedOutput}`,
    },
  ]

  return (
    <div className="ff-demo-canvas-wrap">
      <Freeflow
        nodes={nodes}
        edges={edges}
        nodeTypes={MULTI_OUT_NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
      >
        <Background />
        <Controls />
      </Freeflow>
    </div>
  )
}

// Variable picker & scoped portal

interface PortalPromptNodeData extends Record<string, unknown> {
  prompt: string
  onChangePrompt: (next: string) => void
  onTogglePortal: () => void
  showPortal: boolean
}

function PortalPromptCanvasNode({ data }: NodeProps) {
  const typed = data as PortalPromptNodeData
  return (
    <BaseNode className="ff-demo-node-card">
      <Handle id="in" type="target" position={Position.Left} />
      <BaseNodeHeader>
        <BaseNodeHeaderTitle>Prompt + Variable Chips</BaseNodeHeaderTitle>
      </BaseNodeHeader>
      <BaseNodeContent>
        <textarea
          className="nodrag"
          aria-label="Template with variables"
          rows={2}
          value={typed.prompt}
          onChange={(event) => typed.onChangePrompt(event.target.value)}
        />
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {[
            '{{step.trigger.requester}}',
            '{{step.trigger.ticketId}}',
            '{{env.SUPPORT_EMAIL}}',
          ].map((expr) => (
            <button
              key={expr}
              type="button"
              className="nodrag ff-demo-btn"
              onClick={() => typed.onChangePrompt(`${typed.prompt} ${expr}`)}
            >
              + {expr.slice(2, -2)}
            </button>
          ))}
          <button
            type="button"
            className="nodrag ff-demo-btn"
            onClick={typed.onTogglePortal}
          >
            {typed.showPortal ? 'Hide portal' : 'Open portal'}
          </button>
        </div>
      </BaseNodeContent>
    </BaseNode>
  )
}

const PORTAL_NODE_TYPES = { portalPrompt: PortalPromptCanvasNode }

function PortalVariablesDemo() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [prompt, setPrompt] = useState(
    'Hello {{step.trigger.requester}}, ticket {{step.trigger.ticketId}}.',
  )
  const [showPortal, setShowPortal] = useState(false)

  const togglePortal = useCallback(() => setShowPortal((v) => !v), [])

  const nodes = useMemo<Node[]>(
    () => [
      {
        id: 'trigger',
        position: { x: 20, y: 76 },
        sourcePosition: Position.Right,
        style: { width: 136, height: 48 },
        data: { label: 'Trigger' },
      },
      {
        id: 'prompt-node',
        type: 'portalPrompt',
        position: { x: 210, y: 50 },
        style: { width: 256, height: 186 },
        data: {
          prompt,
          onChangePrompt: setPrompt,
          onTogglePortal: togglePortal,
          showPortal,
        },
      },
    ],
    [prompt, showPortal, togglePortal],
  )

  const edges: Edge[] = [
    {
      id: 'pv-1',
      source: 'trigger',
      target: 'prompt-node',
      targetHandle: 'in',
    },
  ]

  return (
    <ScopedPortalProvider className="ff-portal" theme={theme}>
      <div className="ff-demo-canvas-wrap">
        <Freeflow
          nodes={nodes}
          edges={edges}
          nodeTypes={PORTAL_NODE_TYPES}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        >
          <Background />
          <Controls />
          <Panel position="top-right">
            <button
              type="button"
              className="ff-demo-btn"
              onClick={() =>
                setTheme((t) => (t === 'light' ? 'dark' : 'light'))
              }
            >
              Portal theme: {theme}
            </button>
          </Panel>
        </Freeflow>
        {showPortal && (
          <ScopedPortal>
            <div className="ff-demo-portal-toast">
              Rendered inside scoped{' '}
              <code>.ff-portal[data-ff-theme=&quot;{theme}&quot;]</code>
              <button
                type="button"
                className="ff-demo-btn"
                onClick={() => setShowPortal(false)}
              >
                Close
              </button>
            </div>
          </ScopedPortal>
        )}
      </div>
    </ScopedPortalProvider>
  )
}

export function ComponentDemoCanvas({ id }: { id: string }) {
  switch (id) {
    case 'component:typed-ports':
      return <TypedPortsCanvasDemo />
    case 'component:loop-edges':
      return <LoopEdgesDemo />
    case 'component:sticky-notes':
      return <StickyNotesCanvasDemo />
    case 'component:collapsible-nodes':
      return <CollapsibleNodesCanvasDemo />
    case 'component:dynamic-ports':
      return <DynamicPortsCanvasDemo />
    case 'component:subflow-collapse':
      return <SubflowCollapseCanvasDemo />
    case 'component:multi-output':
      return <MultiOutputVisualizeDemo />
    case 'component:portal-variables':
      return <PortalVariablesDemo />
    default:
      throw new Error(`Unknown component demo "${id}"`)
  }
}
