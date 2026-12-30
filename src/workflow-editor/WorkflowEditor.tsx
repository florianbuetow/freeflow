import { statusLabels } from '../ui/statusLabels'
import { SharedDiagram } from '../freeflow/canvas/sharedDiagram'
import { createStore, useStore } from 'zustand'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from 'react'
import {
  Freeflow,
  FreeflowProvider,
  useFreeflow,
  useEdges,
  useViewport,
  Controls,
  Background,
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  addEdge,
  Handle,
  Position,
  type NodeProps,
  type Connection,
  type Edge,
  type EdgeProps,
  type NodeChangeset,
  type EdgeChangeset,
} from '../freeflow/index'
import { Modal } from '../editor/Modal'
import { Icon } from '../freeflow/canvas/Icon'
import type { Graph } from '../freeflow/canvas/model'
import { layoutWithEngine } from '../layout/engines'
import { BaseNode, BaseNodeHeader, BaseNodeHeaderTitle } from '../ui/baseNode'
import { Button } from './ui/button'
import {
  blockLabels,
  makeBlock,
  template,
  type Block,
  type BlockKind,
  type BlockData,
} from './templateData'
import {
  executeWorkflow,
  type NodeRunState,
  type RunOptions,
} from './workflowRuntime'
import './WorkflowEditor.css'
type Mode =
  (typeof import('../export/downloadCatalog').templateDownloads)[number]
interface Actions {
  patch: (id: string, data: Partial<BlockData>) => void
  remove: (id: string) => void
  insert: (edgeId: string, kind: InsertKind) => void
  run: (id: string) => void
  states: Record<string, NodeRunState>
  running: boolean
  imageModel: string
}
const insertionKinds = ['transform', 'join', 'branch'] as const
type InsertKind = (typeof insertionKinds)[number]
const Context = createContext<Actions | null>(null)
const port = (
  name: string,
  type: 'source' | 'target',
  label: string,
  top: number,
  position: Position,
) => (
  <Handle
    id={name}
    type={type}
    position={position}
    aria-label={label}
    style={
      position === Position.Top || position === Position.Bottom
        ? undefined
        : { top }
    }
  />
)
function WorkflowBlock({ id, data }: NodeProps<Block>) {
  const actions = useContext(Context)
  const edges = useEdges()
  if (!actions) throw new Error('Workflow actions are required')
  const patch = (value: Partial<BlockData>) => actions.patch(id, value),
    state = actions.states[id]
  const ai = ['text', 'generateText', 'generateImage', 'trigger'].includes(
    data.kind,
  )
  const gen = data.kind === 'generateText' || data.kind === 'generateImage'
  const upstreamText = edges.find(
    (edge) => edge.target === id && edge.targetHandle === 'text-input',
  )
  const upstreamState = upstreamText
    ? actions.states[upstreamText.source]
    : undefined
  const displayedText =
    upstreamState?.status === 'success' ? upstreamState.output : data.value
  const status =
    state?.status === 'success'
      ? 'completed'
      : state?.status === 'error'
        ? 'failed'
        : state?.status
  return (
    <BaseNode
      className={'wf-block wf-' + data.kind}
      data-run-status={status}
      tabIndex={-1}
    >
      <BaseNodeHeader>
        <Icon
          name={gen ? 'bolt' : data.kind === 'branch' ? 'branch' : 'box'}
          size={15}
        />
        <BaseNodeHeaderTitle>{data.label}</BaseNodeHeaderTitle>
        {data.kind === 'text' && (
          <button
            type="button"
            className="nodrag"
            title={data.locked ? 'Unlock text' : 'Lock text'}
            aria-label="Lock text"
            aria-pressed={data.locked}
            onClick={() => patch({ locked: !data.locked })}
          >
            {data.locked ? '🔒' : '🔓'}
          </button>
        )}
        <button
          type="button"
          className="nodrag"
          title={'Run ' + data.label}
          aria-label={'Run ' + data.label}
          disabled={actions.running}
          onClick={() => actions.run(id)}
        >
          ▷
        </button>
        {data.kind !== 'trigger' && (
          <button
            type="button"
            className="nodrag"
            title={'Delete ' + data.label}
            aria-label={'Delete ' + data.label}
            disabled={actions.running}
            onClick={() => actions.remove(id)}
          >
            <Icon name="trash" size={14} />
          </button>
        )}
      </BaseNodeHeader>
      {ai &&
        data.kind !== 'trigger' &&
        port('trigger-input', 'target', 'Trigger input', 0, Position.Top)}
      {!['initial', 'trigger'].includes(data.kind) &&
        port(
          ai ? (data.kind === 'text' ? 'text-input' : 'text-prompt') : 'input',
          'target',
          ai ? (data.kind === 'text' ? 'Text input' : 'Prompt input') : 'Input',
          78,
          ai ? Position.Left : Position.Top,
        )}
      {data.kind === 'generateText' &&
        port('text-system', 'target', 'System input', 48, Position.Left)}
      {(data.kind === 'text' || data.kind === 'initial') && (
        <label>
          Text
          <textarea
            className="nodrag"
            disabled={data.locked || Boolean(upstreamText)}
            value={displayedText}
            onChange={(e) => patch({ value: e.target.value })}
          />
        </label>
      )}
      {data.kind === 'branch' && (
        <label>
          True when input contains
          <input
            value={data.condition}
            onChange={(e) => patch({ condition: e.target.value })}
          />
        </label>
      )}
      {data.kind === 'transform' && (
        <label>
          Transform
          <select
            value={data.transform}
            onChange={(e) =>
              patch({ transform: e.target.value as BlockData['transform'] })
            }
          >
            <option value="uppercase">Uppercase</option>
            <option value="lowercase">Lowercase</option>
            <option value="trim">Trim spaces</option>
          </select>
        </label>
      )}
      {gen && (
        <>
          <label>
            {data.kind === 'generateText' ? 'Text model' : 'Image model'}
            <select
              value={data.model}
              onChange={(e) => {
                const model = e.target.value
                if (data.kind !== 'generateImage') {
                  patch({ model })
                  return
                }
                const sizes = compatibleImageSizes(model || actions.imageModel)
                patch({
                  model,
                  size: sizes[0],
                })
              }}
            >
              <option value="">Use settings</option>
              {(data.kind === 'generateText' ? textModels : imageModels).map(
                (model) => (
                  <option key={model}>{model}</option>
                ),
              )}
            </select>
          </label>
          {data.kind === 'generateText' ? (
            <label>
              Temperature · {data.temperature}
              <input
                type="range"
                min="0"
                max="2"
                step=".1"
                value={data.temperature}
                onChange={(e) => patch({ temperature: e.target.valueAsNumber })}
              />
            </label>
          ) : (
            <label>
              Image size
              <select
                value={data.size}
                onChange={(e) => patch({ size: e.target.value })}
              >
                {compatibleImageSizes(data.model || actions.imageModel).map(
                  (s) => (
                    <option key={s}>{s}</option>
                  ),
                )}
              </select>
            </label>
          )}
        </>
      )}
      {data.kind === 'branch' ? (
        <>
          <span className="wf-branches">True / False</span>
          <div className="wf-branch-port wf-branch-port--true">
            {port('true', 'source', 'True branch', 0, Position.Bottom)}
          </div>
          <div className="wf-branch-port wf-branch-port--false">
            {port('false', 'source', 'False branch', 0, Position.Bottom)}
          </div>
        </>
      ) : (
        data.kind !== 'output' &&
        port(
          ai
            ? data.kind === 'trigger'
              ? 'trigger-output'
              : data.kind === 'generateImage'
                ? 'image-output'
                : 'text-output'
            : 'result',
          'source',
          data.kind === 'trigger' ? 'Trigger output' : 'Result',
          65,
          data.kind === 'trigger' || !ai ? Position.Bottom : Position.Right,
        )
      )}
      {gen && (
        <small>
          {data.kind === 'generateText' ? 'Generated text' : 'Image preview'}
        </small>
      )}
      {state?.status === 'success' ? (
        data.kind === 'generateImage' ? (
          <img alt="Generated workflow result" src={state.output} />
        ) : (
          <output className="wf-node-result wf-node-result--completed">
            {state.output}
          </output>
        )
      ) : state ? (
        <output
          className={`wf-node-result wf-node-result--${status}`}
          role={state.status === 'error' ? 'alert' : undefined}
        >
          {state.status === 'error'
            ? state.error
            : state.status === 'running'
              ? (state.output ?? statusLabels.running)
              : state.status === 'cancelled'
                ? statusLabels.cancelled
                : statusLabels.skipped}
        </output>
      ) : (
        gen && <output>Run to preview</output>
      )}
    </BaseNode>
  )
}
const nodeTypes = { block: WorkflowBlock }

function DataflowPath({ edge, path }: { edge: EdgeProps; path: string }) {
  return (
    <>
      <BaseEdge
        id={edge.id}
        path={path}
        className="wf-dataflow-dashes"
        style={{ strokeDasharray: '8 5', ...edge.style }}
        markerStart={edge.markerStart}
        markerEnd={edge.markerEnd}
      />
      <circle
        className="wf-flow-signal"
        r={5}
        pointerEvents="none"
        aria-hidden="true"
      >
        <animateMotion path={path} dur="2.4s" repeatCount="indefinite" />
      </circle>
    </>
  )
}

function AIDataflowEdge(edge: EdgeProps) {
  const [path] = getBezierPath(edge)
  return <DataflowPath edge={edge} path={path} />
}

function WorkflowEdge(props: EdgeProps) {
  const actions = useContext(Context)
  if (!actions) throw new Error('Workflow actions are required')
  const [choosing, choose] = useState(false)
  const [path, x, y] = getBezierPath(props)
  return (
    <>
      <DataflowPath edge={props} path={path} />
      <EdgeLabelRenderer>
        <div
          className="wf-edge-action nopan nodrag"
          style={{ left: x, top: y }}
        >
          <button
            type="button"
            aria-label="Insert a node on this connection"
            aria-expanded={choosing}
            disabled={actions.running}
            onClick={() => choose(!choosing)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') choose(false)
            }}
          >
            <Icon name="plus" size={13} />
          </button>
          {choosing && (
            <fieldset className="wf-edge-options" aria-label="Insert node">
              {insertionKinds.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  disabled={actions.running}
                  onClick={() => actions.insert(props.id, kind)}
                >
                  {blockLabels[kind]}
                </button>
              ))}
            </fieldset>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  )
}

const edgeTypes = { workflow: WorkflowEdge, aiDataflow: AIDataflowEdge }
const flowArrow = {
  type: 'arrowclosed',
  color: 'var(--ff-edge-stroke)',
  width: 10,
  height: 10,
}
const workflowEdgeOptions = { type: 'workflow', markerEnd: flowArrow }
const aiEdgeOptions = {
  type: 'aiDataflow',
  animated: true,
  markerEnd: flowArrow,
}
const minZoom = Number.EPSILON
const maxZoom = 2

function WorkflowControls() {
  const { zoom } = useViewport()
  const api = useFreeflow()
  return (
    <Controls orientation="horizontal" style={{ position: 'static' }}>
      <label className="wf-zoom">
        <input
          aria-label="Zoom level"
          type="range"
          min={minZoom}
          max={maxZoom}
          step="any"
          value={zoom}
          onChange={(event) => void api.zoomTo(event.target.valueAsNumber)}
        />
        <output>{Math.round(zoom * 100)}%</output>
      </label>
    </Controls>
  )
}
const textModels = [
  'o1',
  'o1-mini',
  'o1-preview',
  'o3-mini',
  'o3',
  'o4-mini',
  'gpt-4.1',
  'gpt-4.1-mini',
  'gpt-4.1-nano',
  'gpt-4o',
  'gpt-4o-mini',
  'gpt-4-turbo',
  'gpt-4',
  'gpt-3.5-turbo',
  'chatgpt-4o-latest',
]
const imageModels = ['gpt-image-1', 'dall-e-3', 'dall-e-2']
const imageSizes = {
  'gpt-image-1': ['1024x1024', '1024x1536', '1536x1024'],
  'dall-e-3': ['1024x1024', '1024x1792', '1792x1024'],
  'dall-e-2': ['256x256', '512x512', '1024x1024'],
} as const
const compatibleImageSizes = (model: string): readonly string[] => {
  if (Object.hasOwn(imageSizes, model))
    return imageSizes[model as keyof typeof imageSizes]
  return [...new Set(Object.values(imageSizes).flat())]
}
function createWorkflowStore(mode: Mode) {
  interface WorkflowState {
    nodes: Block[]
    edges: Edge[]
    setNodes: (update: (nodes: Block[]) => Block[]) => void
    setEdges: (update: (edges: Edge[]) => Edge[]) => void
    onNodesChange: (changes: NodeChangeset<Block>) => void
    onEdgesChange: (changes: EdgeChangeset<Edge>) => void
    remove: (id: string) => void
    insert: (id: string, kind: InsertKind) => void
  }
  return createStore<WorkflowState>()((set, get) => ({
    ...template(mode),
    setNodes: (update) => set(({ nodes }) => ({ nodes: update(nodes) })),
    setEdges: (update) => set(({ edges }) => ({ edges: update(edges) })),
    onNodesChange: (changes) =>
      get().setNodes((nodes) => changes.applyTo(nodes)),
    onEdgesChange: (changes) =>
      get().setEdges((edges) => changes.applyTo(edges)),
    remove: (id) =>
      set(({ nodes, edges }) => ({
        nodes: nodes.filter((node) => node.id !== id),
        edges: edges.filter((edge) => edge.source !== id && edge.target !== id),
      })),
    insert: (id, kind) =>
      set(({ nodes, edges }) => {
        const edge = edges.find((entry) => entry.id === id)
        if (!edge) throw new Error('Connection to split is missing')
        const source = nodes.find((node) => node.id === edge.source)
        const target = nodes.find((node) => node.id === edge.target)
        if (!source || !target)
          throw new Error('Connection endpoints are missing')
        const inserted = makeBlock(
          crypto.randomUUID(),
          kind,
          (source.position.x + target.position.x) / 2,
          (source.position.y + target.position.y) / 2,
        )
        return {
          nodes: [...nodes, inserted],
          edges: edges.flatMap((entry) =>
            entry.id === id
              ? [
                  {
                    ...edge,
                    id: crypto.randomUUID(),
                    target: inserted.id,
                    targetHandle: 'input',
                    selected: false,
                  },
                  {
                    ...edge,
                    id: crypto.randomUUID(),
                    source: inserted.id,
                    sourceHandle: kind === 'branch' ? 'true' : 'result',
                    selected: false,
                  },
                ]
              : [entry],
          ),
        }
      }),
  }))
}
function Editor({
  mode,
  standalone,
  embedded,
  promptForKey,
}: {
  mode: Mode
  standalone: boolean
  promptForKey: boolean
  embedded: boolean
}) {
  const shared = useContext(SharedDiagram)
  const Container = embedded ? 'section' : 'main'
  const [graphStore] = useState(() => createWorkflowStore(mode))
  const {
    nodes,
    edges,
    setNodes,
    setEdges,
    onNodesChange,
    onEdgesChange,
    remove,
    insert,
  } = useStore(graphStore)
  const api = useFreeflow(),
    [sidebar, showSidebar] = useState(!shared),
    [settings, openSettings] = useState(false),
    [theme, setTheme] = useState<'system' | 'light' | 'dark'>('system'),
    [needsKey, showKeyHelp] = useState(mode === 'ai' && promptForKey)
  const [provider, setProvider] = useState<RunOptions['provider']>({
    endpoint: 'https://api.openai.com/v1/chat/completions',
    imageEndpoint: 'https://api.openai.com/v1/images/generations',
    textModel: 'gpt-4o-mini',
    imageModel: 'dall-e-2',
    apiKey: '',
  })
  const [states, setStates] = useState<Record<string, NodeRunState>>({}),
    [message, setMessage] = useState('Ready'),
    [running, setRunning] = useState(false),
    [layoutFit, setLayoutFit] = useState(0),
    [layoutPending, setLayoutPending] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      const active = controller.current
      controller.current = null
      active?.abort()
    },
    [],
  )
  useEffect(() => {
    if (layoutFit === 0) return
    const frame = requestAnimationFrame(() => void api.fitView())
    return () => cancelAnimationFrame(frame)
  }, [api, layoutFit])
  const items: BlockKind[] =
    mode === 'ai'
      ? ['text', 'generateText', 'generateImage', 'trigger']
      : ['initial', 'transform', 'join', 'branch', 'output']
  const add = (kind: BlockKind, x: number, y: number) =>
    setNodes((old) => [...old, makeBlock(crypto.randomUUID(), kind, x, y)])
  const drop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const kind = items.find(
      (k) => k === e.dataTransfer.getData('application/freeflow-block'),
    )
    if (kind) {
      const p = api.screenToFlowPosition({ x: e.clientX, y: e.clientY })
      add(kind, p.x, p.y)
    }
  }
  const valid = (c: Connection) => {
    if (c.source === c.target || !c.targetHandle || !c.sourceHandle)
      return false
    const trigger = c.sourceHandle === 'trigger-output'
    if (trigger !== (c.targetHandle === 'trigger-input')) return false
    if (c.sourceHandle === 'image-output') return false
    if (
      mode === 'ai' &&
      edges.some(
        (edge) =>
          edge.target === c.target && edge.targetHandle === c.targetHandle,
      )
    )
      return false
    return true
  }
  const run = async (targetId?: string) => {
    if (controller.current) return
    const abort = new AbortController()
    controller.current = abort
    setStates({})
    setRunning(true)
    setMessage('Running workflow')
    try {
      await executeWorkflow({
        nodes,
        edges,
        provider,
        signal: abort.signal,
        targetId,
        onNodeState: (id, state) => {
          if (controller.current === abort)
            setStates((old) => ({ ...old, [id]: state }))
        },
      })
      if (controller.current === abort) setMessage('Workflow completed')
    } catch (error) {
      if (controller.current === abort)
        setMessage(error instanceof Error ? error.message : String(error))
    } finally {
      if (controller.current === abort) {
        controller.current = null
        setRunning(false)
      }
    }
  }
  const cancelRun = () => {
    const active = controller.current
    if (!active) return
    controller.current = null
    active.abort()
    setStates((old) =>
      Object.fromEntries(
        Object.entries(old).map(([id, state]) => [
          id,
          state.status === 'running' ? { status: 'cancelled' } : state,
        ]),
      ),
    )
    setMessage('Run cancelled')
    setRunning(false)
  }
  const arrange = async () => {
    setLayoutPending(true)
    try {
      const { nodes, edges } = graphStore.getState()
      const graph: Graph = {
        nodes: nodes.map((node) => {
          const width = node.measured?.width ?? node.width
          const height = node.measured?.height ?? node.height
          if (!width || !height)
            throw new Error('Node dimensions are required for layout')
          return {
            id: node.id,
            label: node.data.label,
            kind: node.data.kind,
            ...node.position,
            width,
            height,
            color: 'currentColor',
          }
        }),
        edges: edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'bezier',
          label: '',
        })),
      }
      const result = await layoutWithEngine(graph, {
        engine: 'elk',
        direction: mode === 'workflow' ? 'top-to-bottom' : 'left-to-right',
        origin: { x: 0, y: 0 },
        nodeGap: 60,
        rankGap: 80,
      })
      const positions = new Map(
        result.nodes.map(({ id, x, y }) => [id, { x, y }]),
      )
      setNodes((old) =>
        old.map((node) => {
          const position = positions.get(node.id)
          return position ? { ...node, position } : node
        }),
      )
      setLayoutFit((value) => value + 1)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error))
    } finally {
      setLayoutPending(false)
    }
  }
  return (
    <Container className={'wf-editor ' + theme}>
      <header className="wf-header">
        <button
          className="wf-toggle"
          aria-label="Toggle sidebar"
          onClick={() => showSidebar(!sidebar)}
        >
          <Icon name="layers" />
        </button>
        <a href="/">Freeflow</a>
        <h1>{mode === 'ai' ? 'AI workflow editor' : 'Workflow editor'}</h1>
        {!standalone && (
          <a
            className="wf-download"
            href={'/downloads/freeflow-' + mode + '.zip'}
          >
            Download project
          </a>
        )}
        <Button onClick={() => openSettings(!settings)}>Settings</Button>
      </header>
      <div className="wf-body">
        {sidebar && (
          <aside>
            <h2>Nodes</h2>
            {items.map((k) => (
              <button
                key={k}
                draggable
                onDragStart={(e) =>
                  e.dataTransfer.setData('application/freeflow-block', k)
                }
                onClick={() => {
                  const last = nodes.at(-1)
                  add(
                    k,
                    (last?.position.x ?? 0) + 70,
                    (last?.position.y ?? 0) + 95,
                  )
                }}
              >
                <Icon
                  name={
                    k === 'branch'
                      ? 'branch'
                      : k === 'generateImage'
                        ? 'diamond'
                        : 'box'
                  }
                />
                {blockLabels[k]}
              </button>
            ))}
          </aside>
        )}
        <div
          className="wf-stage"
          onDragOver={(e) => e.preventDefault()}
          onDrop={drop}
        >
          <Context.Provider
            value={{
              states,
              running,
              imageModel: provider.imageModel,
              remove,
              insert: (edgeId, kind) => {
                insert(edgeId, kind)
                void arrange()
              },
              run: (id) => void run(id),
              patch: (id, patch) =>
                setNodes((old) =>
                  old.map((n) =>
                    n.id === id ? { ...n, data: { ...n.data, ...patch } } : n,
                  ),
                ),
            }}
          >
            <Freeflow
              minZoom={minZoom}
              maxZoom={maxZoom}
              nodes={nodes}
              edges={edges}
              fitView
              forceColorMode={theme}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              defaultEdgeOptions={
                mode === 'workflow' ? workflowEdgeOptions : aiEdgeOptions
              }
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              isValidConnection={valid}
              onConnect={(c) => setEdges((old) => addEdge(c, old))}
            >
              {!shared && <Background />}
            </Freeflow>
          </Context.Provider>
        </div>
      </div>
      <div className="wf-footer">
        {!shared && <WorkflowControls />}
        <div className="wf-run">
          <output aria-live="polite">{message}</output>
          {running ? (
            <Button onClick={cancelRun}>Cancel run</Button>
          ) : (
            <Button onClick={() => void run()}>Run workflow</Button>
          )}
        </div>
      </div>
      {needsKey && (
        <div className="wf-scrim">
          <Modal label="Provider setup" onDismiss={() => showKeyHelp(false)}>
            <h2>Set up an AI provider</h2>
            <p>
              Enter an API key in Settings to run the OpenAI models, or
              configure a local endpoint.
            </p>
            <button
              onClick={() => {
                showKeyHelp(false)
                openSettings(true)
              }}
            >
              Open Settings
            </button>
            <button onClick={() => showKeyHelp(false)}>Close</button>
          </Modal>
        </div>
      )}
      {settings && (
        <dialog open className="wf-settings" aria-label="Workflow settings">
          <header>
            <h2>Settings</h2>
            <button
              aria-label="Close settings"
              onClick={() => openSettings(false)}
            >
              ×
            </button>
          </header>
          <label>
            Color mode
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as typeof theme)}
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <Button disabled={layoutPending} onClick={() => void arrange()}>
            {layoutPending ? 'Arranging…' : 'Auto layout'}
          </Button>
          {mode === 'ai' &&
            (
              [
                'endpoint',
                'textModel',
                'imageEndpoint',
                'imageModel',
                'apiKey',
              ] as const
            ).map((key) => (
              <label key={key}>
                {
                  {
                    endpoint: 'Chat completions endpoint',
                    imageEndpoint: 'Image generations endpoint',
                    textModel: 'Default text model',
                    imageModel: 'Default image model',
                    apiKey: 'API key',
                  }[key]
                }
                <input
                  autoComplete="off"
                  type={key === 'apiKey' ? 'password' : 'text'}
                  value={provider[key]}
                  onChange={(e) => {
                    const value = e.target.value
                    setProvider((old) => ({ ...old, [key]: value }))
                    if (key !== 'imageModel') return
                    const sizes = compatibleImageSizes(value)
                    setNodes((old) =>
                      old.map((node) => {
                        if (
                          node.data.kind !== 'generateImage' ||
                          node.data.model ||
                          sizes.includes(node.data.size)
                        )
                          return node
                        return {
                          ...node,
                          data: { ...node.data, size: sizes[0] },
                        }
                      }),
                    )
                  }}
                />
              </label>
            ))}
        </dialog>
      )}
    </Container>
  )
}
export default function WorkflowEditor({
  mode,
  standalone = false,
  embedded = false,
  promptForKey = true,
}: {
  mode: Mode
  promptForKey?: boolean
  embedded?: boolean
  standalone?: boolean
}) {
  return (
    <FreeflowProvider initialMinZoom={minZoom}>
      <Editor
        mode={mode}
        standalone={standalone}
        embedded={embedded}
        promptForKey={promptForKey}
      />
    </FreeflowProvider>
  )
}
