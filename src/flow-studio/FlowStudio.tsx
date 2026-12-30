import { statusLabels } from '../ui/statusLabels'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from 'react'
import { useStore } from 'zustand'
import {
  addEdge,
  Background,
  BUILTIN_THEMES,
  Controls,
  Freeflow,
  FreeflowProvider,
  FreeflowThemeScope,
  resolveTheme,
  themeStyleVariables,
  useFreeflowTheme,
  type Connection,
  type EdgeChangeset,
  type FreeflowTheme,
  type NodeChangeset,
  type FreeflowInstance,
} from '../freeflow/index'
import { ScopedPortalProvider } from '../ui/primitives'
import { isTypedPortCompatible, type PortType } from '../ui/graphPrimitives'
import { createLocalExecutionPort, isFinalRunStatus } from './execution'
import { matchesOutputPort, mapDiagramToDefinition } from './mapping'
import {
  createStarterExecutors,
  QUOTA_APPROVAL_DIAGRAM,
  STARTER_NODE_TYPES,
  STARTER_TEMPLATES,
} from './presets'
import { PlaygroundDrawer } from './PlaygroundDrawer'
import {
  ApprovalPanel,
  PropertiesForm,
  RunOutputInspector,
} from './PropertiesForm'
import { createFlowStudioStore, type FlowStudioStore } from './store'
import type {
  StudioToolbarFlags,
  ApprovalPrompt,
  NodeTypeDefinition,
  ApprovalSubmission,
  FlowStudioMessages,
  FlowStudioPlugin,
  WorkflowDiagram,
  WorkflowEdge,
  WorkflowExecutionPort,
  WorkflowNode,
  WorkflowTemplate,
} from './types'
import { collectVariableSuggestions } from './variables'
import { WorkflowNodeRuntimeContext } from './nodeRuntimeContext'
import { WorkflowCanvasNode, WorkflowStickyNote } from './WorkflowNode'
import './styles/base.css'
import './styles/theme.css'

interface StudioContextValue {
  store: FlowStudioStore
  nodeTypes: readonly NodeTypeDefinition[]
  nodeTypeMap: ReadonlyMap<string, NodeTypeDefinition>
  templates: readonly WorkflowTemplate[]
  plugins: readonly FlowStudioPlugin[]
  messages: Required<FlowStudioMessages>
  toolbarFlags: StudioToolbarFlags
  executionPort: WorkflowExecutionPort
  startRun: (
    stopNodeId?: string,
    initialInput?: Record<string, unknown>,
  ) => Promise<void>
  cancelRun: () => Promise<void>
  confirmApproval: (decision: ApprovalSubmission) => Promise<
    | { ok: true }
    | {
        ok: false
        code:
          | 'already_resolved'
          | 'not_waiting'
          | 'stale_attempt'
          | 'rejected_decision'
        message: string
      }
  >
  headerExtra?: ReactNode
  themePresetId: string
  setThemePresetId: (id: string) => void
}

const DEFAULT_MESSAGES: Required<FlowStudioMessages> = {
  runWorkflow: '▶ Run workflow',
  stopRun: 'Stop run',
  paletteTitle: 'Palette',
  inspectorTitle: 'Inspector',
  playgroundTitle: 'Playground',
}

const StudioContext = createContext<StudioContextValue | null>(null)

function useStudioContext(): StudioContextValue {
  const ctx = useContext(StudioContext)
  if (!ctx) {
    throw new Error(
      'FlowStudio compound components must be used inside <FlowStudio.Root>',
    )
  }
  return ctx
}

export type WorkflowPersistence =
  'none' | 'localStorage' | { onSave: (diagram: WorkflowDiagram) => void }

export interface FlowStudioRootProps {
  initialDiagram?: WorkflowDiagram
  nodeTypes?: readonly NodeTypeDefinition[]
  templates?: readonly WorkflowTemplate[]
  plugins?: readonly FlowStudioPlugin[]
  locale?: string
  messages?: FlowStudioMessages
  executionPort?: WorkflowExecutionPort
  persistence?: WorkflowPersistence
  storageKey?: string
  toolbarFlags?: StudioToolbarFlags
  className?: string
  headerExtra?: ReactNode
  children?: ReactNode
}

const CANVAS_NODE_TYPES = {
  workflowNode: WorkflowCanvasNode,
  stickyNote: WorkflowStickyNote,
}

export function FlowStudioRoot({
  initialDiagram = QUOTA_APPROVAL_DIAGRAM,
  nodeTypes = STARTER_NODE_TYPES,
  templates = STARTER_TEMPLATES,
  plugins = [],
  locale = 'en',
  messages,
  executionPort,
  persistence = 'none',
  storageKey = 'freeflow-flow-studio',
  toolbarFlags = {},
  className,
  headerExtra,
  children,
}: FlowStudioRootProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [store] = useState<FlowStudioStore>(() => {
    let seed = initialDiagram
    if (persistence === 'localStorage') {
      const saved = window.localStorage.getItem(storageKey)
      if (saved !== null) {
        const parsed = JSON.parse(saved) as Partial<WorkflowDiagram>
        if (
          parsed &&
          Array.isArray(parsed.nodes) &&
          Array.isArray(parsed.edges) &&
          typeof parsed.name === 'string'
        ) {
          seed = parsed as WorkflowDiagram
        }
      }
    }
    return createFlowStudioStore(seed)
  })
  const [defaultPort] = useState<WorkflowExecutionPort>(() =>
    createLocalExecutionPort(createStarterExecutors()),
  )
  const activePort = executionPort ?? defaultPort
  const resolvedMessages = useMemo(
    () => ({ ...DEFAULT_MESSAGES, ...messages }),
    [messages],
  )

  const unsubRef = useRef<(() => void) | null>(null)
  useEffect(() => {
    return () => {
      unsubRef.current?.()
    }
  }, [])

  const nodes = useStore(store, (s) => s.nodes)
  const edges = useStore(store, (s) => s.edges)
  const workflowName = useStore(store, (s) => s.workflowName)

  useEffect(() => {
    if (persistence === 'none') return
    const diagram = store.getState().toDiagram()
    if (persistence === 'localStorage') {
      window.localStorage.setItem(storageKey, JSON.stringify(diagram))
      return
    }
    persistence.onSave(diagram)
  }, [edges, nodes, persistence, storageKey, store, workflowName])

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      const state = store.getState()
      if (state.run.status !== 'idle') return
      const mod = event.metaKey || event.ctrlKey
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) state.redo()
        else state.undo()
      } else if (mod && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        state.redo()
      } else if (mod && event.key.toLowerCase() === 'c') {
        event.preventDefault()
        state.copySelected()
      } else if (mod && event.key.toLowerCase() === 'v') {
        event.preventDefault()
        state.pasteClipboard()
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        if (state.selectedNodeId) {
          event.preventDefault()
          state.deleteSelected()
        }
      }
    }
    el.addEventListener('keydown', onKeyDown)
    return () => el.removeEventListener('keydown', onKeyDown)
  }, [store])

  const nodeTypeMap = useMemo(
    () => new Map(nodeTypes.map((def) => [def.type, def])),
    [nodeTypes],
  )

  const inheritedTheme = useFreeflowTheme()
  const [localPresetId, setLocalPresetId] = useState<string>('')
  const activePreset: FreeflowTheme | null = useMemo(
    () => (localPresetId ? resolveTheme(localPresetId) : inheritedTheme),
    [localPresetId, inheritedTheme],
  )
  const theme = useStore(store, (s) => s.theme)
  useEffect(() => {
    if (activePreset) {
      store.getState().setTheme(activePreset.scheme)
    }
  }, [activePreset, store])
  const layoutDirection = useStore(store, (s) => s.layoutDirection)
  const runStatus = useStore(store, (s) => s.run.status)
  const isRunMode = runStatus !== 'idle'

  const startRun = useCallback(
    async (stopNodeId?: string, initialInput: Record<string, unknown> = {}) => {
      unsubRef.current?.()
      store.getState().resetRun()
      const diagram = store.getState().toDiagram()
      const definition = mapDiagramToDefinition(diagram)
      const { executionId } = await activePort.startRun({
        workflowId: definition.workflowId,
        definition,
        initialInput,
        variables: {},
        global: diagram.envVars,
        ...(stopNodeId ? { stopNodeId } : {}),
      })
      unsubRef.current = activePort.subscribeRun(executionId, (message) => {
        store.getState().applyRunMessage(message)
      })
    },
    [activePort, store],
  )

  const cancelRun = useCallback(async () => {
    const executionId = store.getState().run.executionId
    if (!executionId) return
    await activePort.cancelRun(executionId)
  }, [activePort, store])

  const confirmApproval = useCallback(
    (decision: ApprovalSubmission) => activePort.resolveDecision(decision),
    [activePort],
  )

  const value = useMemo<StudioContextValue>(
    () => ({
      store,
      nodeTypes,
      nodeTypeMap,
      templates,
      plugins,
      messages: resolvedMessages,
      toolbarFlags,
      executionPort: activePort,
      startRun,
      cancelRun,
      confirmApproval,
      headerExtra,
      themePresetId: localPresetId || (inheritedTheme?.id ?? ''),
      setThemePresetId: setLocalPresetId,
    }),
    [
      store,
      nodeTypes,
      nodeTypeMap,
      templates,
      plugins,
      resolvedMessages,
      toolbarFlags,
      activePort,
      startRun,
      cancelRun,
      confirmApproval,
      headerExtra,
      localPresetId,
      inheritedTheme,
    ],
  )

  return (
    <FreeflowThemeScope theme={activePreset}>
      <StudioContext.Provider value={value}>
        <ScopedPortalProvider className="ff-fs-portal" theme={theme}>
          <div
            ref={rootRef}
            lang={locale}
            className={[
              'ff-fs-root',
              activePreset ? 'ff-theme' : '',
              activePreset?.className ?? '',
              className,
            ]
              .filter(Boolean)
              .join(' ')}
            data-theme={theme}
            data-ff-theme={activePreset?.id}
            data-ff-theme-scheme={activePreset?.scheme}
            data-mode={isRunMode ? 'run' : 'edit'}
            data-direction={layoutDirection}
            style={activePreset ? themeStyleVariables(activePreset) : undefined}
          >
            <FreeflowProvider>
              {children ?? <FlowStudioLayout />}
            </FreeflowProvider>
          </div>
        </ScopedPortalProvider>
      </StudioContext.Provider>
    </FreeflowThemeScope>
  )
}

export function FlowStudioHeader() {
  const {
    store,
    templates,
    plugins,
    messages,
    toolbarFlags,
    startRun,
    cancelRun,
    themePresetId,
    setThemePresetId,
    headerExtra,
  } = useStudioContext()
  const workflowName = useStore(store, (s) => s.workflowName)
  const workflowId = useStore(store, (s) => s.workflowId)
  const theme = useStore(store, (s) => s.theme)
  const direction = useStore(store, (s) => s.layoutDirection)
  const canUndo = useStore(store, (s) => s.canUndo)
  const canRedo = useStore(store, (s) => s.canRedo)
  const libraryOpen = useStore(store, (s) => s.libraryOpen)
  const isPropertiesOpen = useStore(store, (s) => s.isPropertiesOpen)
  const logDrawerClosed = useStore(store, (s) => s.logDrawerClosed)
  const isPlaygroundOpen = useStore(store, (s) => s.isPlaygroundOpen)
  const runStatus = useStore(store, (s) => s.run.status)

  const isActiveRun =
    runStatus === 'pending' ||
    runStatus === 'running' ||
    runStatus === 'waiting' ||
    runStatus === 'cancelling'

  return (
    <header className="ff-fs-header" aria-label="Workflow editor toolbar">
      <div className="ff-fs-header__group">
        {toolbarFlags.libraryToggle !== false && (
          <button
            type="button"
            className="ff-fs-btn"
            aria-pressed={libraryOpen}
            onClick={() => store.getState().toggleLibrary()}
          >
            {messages.paletteTitle}
          </button>
        )}
        {toolbarFlags.workflowName !== false && (
          <input
            aria-label="Workflow name"
            className="ff-fs-name-input"
            value={workflowName}
            disabled={runStatus !== 'idle'}
            onChange={(event) =>
              store.getState().setWorkflowName(event.target.value)
            }
          />
        )}
        {toolbarFlags.templates !== false && templates.length > 0 && (
          <select
            aria-label="Workflow template"
            className="ff-fs-select"
            style={{ width: 'auto' }}
            value={workflowId}
            onChange={(event) => {
              const found = templates.find((t) => t.id === event.target.value)
              if (found) store.getState().loadDiagram(found.diagram)
            }}
          >
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="ff-fs-header__group">
        {toolbarFlags.undoRedo !== false && (
          <>
            <button
              type="button"
              className="ff-fs-btn"
              disabled={!canUndo || runStatus !== 'idle'}
              onClick={() => store.getState().undo()}
            >
              Undo
            </button>
            <button
              type="button"
              className="ff-fs-btn"
              disabled={!canRedo || runStatus !== 'idle'}
              onClick={() => store.getState().redo()}
            >
              Redo
            </button>
          </>
        )}
        {toolbarFlags.addNote !== false && (
          <button
            type="button"
            className="ff-fs-btn"
            disabled={runStatus !== 'idle'}
            onClick={() => store.getState().addStickyNote({ x: 120, y: 20 })}
          >
            + Note
          </button>
        )}
        {toolbarFlags.minimizeAll !== false && (
          <button
            type="button"
            className="ff-fs-btn"
            onClick={() => store.getState().toggleMinimizeAll()}
          >
            Minimize all
          </button>
        )}
        {toolbarFlags.direction !== false && (
          <button
            type="button"
            className="ff-fs-btn"
            onClick={() =>
              store
                .getState()
                .setLayoutDirection(direction === 'RIGHT' ? 'DOWN' : 'RIGHT')
            }
          >
            {direction === 'RIGHT' ? 'Horizontal' : 'Vertical'}
          </button>
        )}
        {toolbarFlags.themeToggle !== false && (
          <>
            <select
              aria-label="Theme preset"
              className="ff-fs-select"
              value={themePresetId}
              onChange={(event) => setThemePresetId(event.target.value)}
            >
              <option value="">Default theme</option>
              {BUILTIN_THEMES.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="ff-fs-btn"
              onClick={() =>
                store.getState().setTheme(theme === 'light' ? 'dark' : 'light')
              }
            >
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>
          </>
        )}
        {toolbarFlags.logToggle !== false && (
          <button
            type="button"
            className="ff-fs-btn"
            aria-pressed={!logDrawerClosed}
            onClick={() => store.getState().toggleLog()}
          >
            Run log
          </button>
        )}
        {toolbarFlags.playgroundToggle !== false && (
          <button
            type="button"
            className="ff-fs-btn"
            aria-pressed={isPlaygroundOpen}
            onClick={() => store.getState().togglePlayground()}
          >
            {messages.playgroundTitle}
          </button>
        )}
        {toolbarFlags.propertiesToggle !== false && (
          <button
            type="button"
            className="ff-fs-btn"
            aria-pressed={isPropertiesOpen}
            onClick={() => store.getState().toggleProperties()}
          >
            {messages.inspectorTitle}
          </button>
        )}
        {toolbarFlags.run !== false &&
          (isActiveRun ? (
            <button
              type="button"
              className="ff-fs-btn ff-fs-btn--danger"
              onClick={() => void cancelRun()}
            >
              {messages.stopRun}
            </button>
          ) : (
            <>
              {runStatus !== 'idle' && (
                <button
                  type="button"
                  className="ff-fs-btn"
                  onClick={() => store.getState().resetRun()}
                >
                  Edit mode
                </button>
              )}
              <button
                type="button"
                className="ff-fs-btn ff-fs-btn--primary"
                onClick={() => void startRun()}
              >
                {messages.runWorkflow}
              </button>
            </>
          ))}
        <div className="ff-fs-header__slot">
          {plugins.map((plugin) =>
            plugin.renderHeaderTools ? (
              <span key={plugin.id}>{plugin.renderHeaderTools()}</span>
            ) : null,
          )}
          {headerExtra}
        </div>
      </div>
    </header>
  )
}

export function FlowStudioPalette() {
  const { store, nodeTypes, plugins } = useStudioContext()
  const isOpen = useStore(store, (s) => s.libraryOpen)
  const query = useStore(store, (s) => s.paletteQuery)
  const activePortFilter = useStore(store, (s) => s.activePortFilter)
  const isRunMode = useStore(store, (s) => s.run.status !== 'idle')

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return nodeTypes.filter((def) => {
      if (
        activePortFilter &&
        def.inputPortType &&
        !isTypedPortCompatible(activePortFilter, [def.inputPortType])
      ) {
        return false
      }
      if (!needle) return true
      return [def.label, def.category, def.description, def.type]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [nodeTypes, query, activePortFilter])

  const grouped = useMemo(() => {
    const map = new Map<string, NodeTypeDefinition[]>()
    for (const def of filtered) {
      const list = map.get(def.category) ?? []
      list.push(def)
      map.set(def.category, list)
    }
    return [...map.entries()]
  }, [filtered])

  return (
    <aside
      className="ff-fs-palette"
      data-open={isOpen ? 'true' : 'false'}
      aria-label="Node palette"
    >
      <div className="ff-fs-palette__header">
        <input
          type="search"
          aria-label="Search nodes"
          className="ff-fs-input"
          placeholder="Search nodes…"
          value={query}
          onChange={(event) =>
            store.getState().setPaletteQuery(event.target.value)
          }
        />
        {activePortFilter && (
          <button
            type="button"
            className="ff-fs-chip-btn"
            onClick={() => store.getState().setActivePortFilter(null)}
          >
            Port filter: {activePortFilter} ×
          </button>
        )}
      </div>

      <div className="ff-fs-palette__list">
        {grouped.map(([category, defs]) => (
          <section key={category} aria-label={category}>
            <div className="ff-fs-palette__category-title">{category}</div>
            <div style={{ display: 'grid', gap: 6 }}>
              {defs.map((def) => (
                <button
                  key={def.type}
                  type="button"
                  draggable={!isRunMode}
                  disabled={isRunMode}
                  className="ff-fs-palette__item"
                  onDragStart={(event: DragEvent<HTMLButtonElement>) => {
                    event.dataTransfer.setData(
                      'application/freeflow-node-type',
                      def.type,
                    )
                    event.dataTransfer.effectAllowed = 'move'
                  }}
                  onClick={() =>
                    store.getState().addNodeFromDefinition(def, {
                      x: 180 + store.getState().nodes.length * 36,
                      y: 120 + (store.getState().nodes.length % 3) * 44,
                    })
                  }
                >
                  <strong>{def.label}</strong>
                  <span>{def.description}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
        {grouped.length === 0 && (
          <p className="ff-fs-field__hint">No nodes match this filter.</p>
        )}
        {plugins.map((plugin) =>
          plugin.renderPaletteFooter ? (
            <div key={plugin.id} className="ff-fs-palette__slot">
              {plugin.renderPaletteFooter()}
            </div>
          ) : null,
        )}
      </div>
    </aside>
  )
}

export function FlowStudioCanvas() {
  const { store, nodeTypeMap, plugins, startRun, cancelRun } =
    useStudioContext()
  const nodes = useStore(store, (s) => s.nodes)
  const edges = useStore(store, (s) => s.edges)
  const theme = useStore(store, (s) => s.theme)
  const layoutDirection = useStore(store, (s) => s.layoutDirection)
  const activePortFilter = useStore(store, (s) => s.activePortFilter)
  const run = useStore(store, (s) => s.run)
  const isRunMode = run.status !== 'idle'
  const flowInstanceRef = useRef<FreeflowInstance<
    WorkflowNode,
    WorkflowEdge
  > | null>(null)

  const styledEdges = useMemo(() => {
    if (!isRunMode) return edges
    return edges.map((edge) => {
      const src = run.nodeStates[edge.source]
      const dst = run.nodeStates[edge.target]
      let runClass = ''
      if (src?.status === 'skipped' || dst?.status === 'skipped') {
        runClass = 'ff-fs-edge--out-of-run'
      } else if (src?.status === 'completed' || src?.status === 'failed') {
        const routed = matchesOutputPort(
          src.nextPort,
          edge.sourceHandle ?? undefined,
        )
        if (!routed) {
          runClass = 'ff-fs-edge--out-of-run'
        } else if (dst?.status === 'running' || dst?.status === 'waiting') {
          runClass = 'ff-fs-edge--running'
        } else if (dst?.status === 'completed') {
          runClass = 'ff-fs-edge--completed'
        }
      }
      if (!runClass) return edge
      return {
        ...edge,
        className: edge.className ? `${edge.className} ${runClass}` : runClass,
      }
    })
  }, [edges, isRunMode, run.nodeStates])

  const waitingNodes = useMemo(
    () =>
      Object.entries(run.nodeStates)
        .filter(([, state]) => state.status === 'waiting')
        .map(([id]) => id),
    [run.nodeStates],
  )

  const onNodesChange = useCallback(
    (changes: NodeChangeset<WorkflowNode>) => {
      // Execution badges resize cards even while editing is locked.
      if (
        isRunMode &&
        changes.toArray().some((change) => change.type !== 'dimensions')
      )
        return
      store.getState().setNodes((current) => changes.applyTo(current))
    },
    [isRunMode, store],
  )

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<WorkflowEdge>) => {
      if (isRunMode) return
      store.getState().setEdges((current) => changes.applyTo(current))
    },
    [isRunMode, store],
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      if (isRunMode) return
      const target = store
        .getState()
        .nodes.find((node) => node.id === connection.target)
      if (target?.data.isStartNode) return
      store.getState().setEdges((current) => addEdge(connection, current))
    },
    [isRunMode, store],
  )

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault()
      if (isRunMode) return
      const jsonFile = Array.from(event.dataTransfer.files).find((file) =>
        file.name.endsWith('.json'),
      )
      if (jsonFile) {
        void jsonFile.text().then((raw) => {
          const parsed = JSON.parse(raw) as WorkflowDiagram
          if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
            store.getState().loadDiagram(parsed)
          }
        })
        return
      }
      const nodeType = event.dataTransfer.getData(
        'application/freeflow-node-type',
      )
      const def = nodeTypeMap.get(nodeType)
      if (!def) return
      const instance = flowInstanceRef.current
      if (instance) {
        const flowPos = instance.screenToFlowPosition({
          x: event.clientX,
          y: event.clientY,
        })
        store.getState().addNodeFromDefinition(def, {
          x: Math.round(flowPos.x - 132),
          y: Math.round(flowPos.y - 40),
        })
        return
      }
      const bounds = event.currentTarget.getBoundingClientRect()
      store.getState().addNodeFromDefinition(def, {
        x: Math.round(event.clientX - bounds.left - 132),
        y: Math.round(event.clientY - bounds.top - 40),
      })
    },
    [isRunMode, nodeTypeMap, store],
  )

  const runtimeValue = useMemo(
    () => ({
      nodeTypeMap,
      layoutDirection,
      runNodeStates: run.nodeStates,
      isRunMode,
      activePortFilter,
      plugins,
      onRunUpToNode: (nodeId: string) => void startRun(nodeId),
      onSelectDecide: (nodeId: string) => store.getState().selectNode(nodeId),
      onSelectOutput: (nodeId: string, outputId: string) =>
        store.getState().selectNodeOutput(nodeId, outputId),
      onUpdateNote: (
        nodeId: string,
        patch: { text?: string; color?: string },
      ) => store.getState().updateNodeProperties(nodeId, patch),
      onToggleCollapse: (nodeId: string) => {
        const target = store.getState().nodes.find((n) => n.id === nodeId)
        if (!target) return
        store.getState().updateNodeMeta(nodeId, {
          collapsed: !target.data.collapsed,
        })
      },
      onPortFilter: (portType: PortType) =>
        store.getState().setActivePortFilter(portType),
    }),
    [
      activePortFilter,
      plugins,
      nodeTypeMap,
      layoutDirection,
      run.nodeStates,
      isRunMode,
      startRun,
      store,
    ],
  )

  return (
    <div
      className="ff-fs-canvas-shell"
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
    >
      {run.status !== 'idle' && (
        <output className="ff-fs-run-pill" aria-label="Run status">
          <span className="ff-fs-badge" data-status={run.status}>
            {statusLabels[run.status]}
          </span>
          {run.outcome && (
            <span>
              Outcome: <strong>{run.outcome.value}</strong>
            </span>
          )}
          {!isFinalRunStatus(run.status) && (
            <button
              type="button"
              className="ff-fs-chip-btn"
              onClick={() => void cancelRun()}
            >
              Stop
            </button>
          )}
          {isFinalRunStatus(run.status) && (
            <button
              type="button"
              className="ff-fs-chip-btn"
              onClick={() => store.getState().resetRun()}
            >
              Back to edit
            </button>
          )}
        </output>
      )}

      {waitingNodes.length > 0 && (
        <div className="ff-fs-snackbar" role="alert">
          <span>
            {waitingNodes.length === 1
              ? 'Waiting for human decision'
              : `${waitingNodes.length} decisions are waiting`}
          </span>
          <button
            type="button"
            className="ff-fs-btn ff-fs-btn--primary"
            onClick={() => store.getState().selectNode(waitingNodes[0])}
          >
            Decide
          </button>
        </div>
      )}

      <WorkflowNodeRuntimeContext.Provider value={runtimeValue}>
        <Freeflow
          nodes={nodes}
          edges={styledEdges}
          nodeTypes={CANVAS_NODE_TYPES}
          forceColorMode={theme}
          onInit={(instance) => {
            flowInstanceRef.current = instance
          }}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_event, node) => store.getState().selectNode(node.id)}
          onPaneClick={() => store.getState().selectNode(null)}
          nodesDraggable={!isRunMode}
          nodesConnectable={!isRunMode}
          fitView
        >
          {!isRunMode && <Background />}
          <Controls />
        </Freeflow>
      </WorkflowNodeRuntimeContext.Provider>
    </div>
  )
}

export function FlowStudioInspector() {
  const { store, nodeTypes, nodeTypeMap, plugins, confirmApproval } =
    useStudioContext()
  const isOpen = useStore(store, (s) => s.isPropertiesOpen)
  const selectedNodeId = useStore(store, (s) => s.selectedNodeId)
  const nodes = useStore(store, (s) => s.nodes)
  const edges = useStore(store, (s) => s.edges)
  const envVars = useStore(store, (s) => s.envVars)
  const approvalDrafts = useStore(store, (s) => s.approvalDrafts)
  const run = useStore(store, (s) => s.run)
  const isRunMode = run.status !== 'idle'

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  )
  const definition = selectedNode
    ? nodeTypeMap.get(selectedNode.data.nodeType)
    : undefined

  const suggestions = useMemo(
    () =>
      selectedNode
        ? collectVariableSuggestions({
            nodeId: selectedNode.id,
            nodes,
            edges,
            nodeTypes,
            envVars,
          })
        : [],
    [selectedNode, nodes, edges, nodeTypes, envVars],
  )

  const nodeRunState = selectedNode
    ? run.nodeStates[selectedNode.id]
    : undefined
  const approvalPrompt = selectedNode?.data.properties.approvalPrompt as
    ApprovalPrompt | undefined

  const proposal = useMemo(() => {
    if (!selectedNode || !approvalPrompt) return {}
    const sourceId =
      approvalPrompt.draftSourceStepId ??
      edges.find((edge) => edge.target === selectedNode.id)?.source
    const sourceOut = sourceId ? run.nodeStates[sourceId]?.output : undefined
    return sourceOut && typeof sourceOut === 'object'
      ? (sourceOut as Record<string, unknown>)
      : {}
  }, [selectedNode, approvalPrompt, edges, run.nodeStates])

  return (
    <aside
      className="ff-fs-properties"
      data-open={isOpen ? 'true' : 'false'}
      aria-label="Properties inspector"
    >
      <div className="ff-fs-properties__head">
        <strong>{selectedNode ? selectedNode.data.label : 'Properties'}</strong>
        {selectedNode && (
          <span className="ff-fs-badge">
            {definition?.label ?? selectedNode.data.nodeType}
          </span>
        )}
      </div>

      <div className="ff-fs-properties__body">
        {!selectedNode && (
          <p className="ff-fs-field__hint">
            Select a step on the canvas to configure its fields, pin inputs onto
            the node card, or inspect run outputs.
          </p>
        )}

        {selectedNode &&
          nodeRunState?.status === 'waiting' &&
          run.executionId &&
          approvalPrompt && (
            <ApprovalPanel
              key={`${run.executionId}:${selectedNode.id}:${nodeRunState.attempt}`}
              executionId={run.executionId}
              nodeId={selectedNode.id}
              attempt={nodeRunState.attempt}
              request={approvalPrompt}
              proposal={proposal}
              savedDraft={
                approvalDrafts[
                  `${run.executionId}:${selectedNode.id}:${nodeRunState.attempt}`
                ]
              }
              onSaveDraft={(draft) =>
                store
                  .getState()
                  .storeApprovalDraft(
                    `${run.executionId}:${selectedNode.id}:${nodeRunState.attempt}`,
                    draft,
                  )
              }
              onClearDraft={() =>
                store
                  .getState()
                  .clearApprovalDraft(
                    `${run.executionId}:${selectedNode.id}:${nodeRunState.attempt}`,
                  )
              }
              onSubmit={confirmApproval}
            />
          )}

        {selectedNode && nodeRunState && nodeRunState.status !== 'idle' && (
          <RunOutputInspector
            nodeId={selectedNode.id}
            state={nodeRunState}
            events={run.events}
          />
        )}

        {selectedNode && definition && (
          <PropertiesForm
            key={selectedNode.id}
            node={selectedNode}
            definition={definition}
            suggestions={suggestions}
            readOnly={isRunMode}
            onChangeProperties={(patch) =>
              store.getState().updateNodeProperties(selectedNode.id, patch)
            }
            onChangeLabel={(label) =>
              store.getState().updateNodeMeta(selectedNode.id, { label })
            }
            onTogglePinField={(fieldKey) =>
              store.getState().togglePinField(selectedNode.id, fieldKey)
            }
            onToggleExposeInput={(fieldKey) =>
              store.getState().toggleExposeInput(selectedNode.id, fieldKey)
            }
            onToggleFrozen={() =>
              store.getState().updateNodeMeta(selectedNode.id, {
                frozen: !selectedNode.data.frozen,
              })
            }
            onToggleToolMode={() =>
              store.getState().updateNodeMeta(selectedNode.id, {
                toolMode: !selectedNode.data.toolMode,
              })
            }
            onDeleteNode={() => store.getState().deleteSelected()}
          />
        )}
        {plugins.map((plugin) =>
          plugin.renderPropertiesFooter ? (
            <div key={plugin.id} className="ff-fs-properties__slot">
              {plugin.renderPropertiesFooter(selectedNode)}
            </div>
          ) : null,
        )}
      </div>
    </aside>
  )
}

export function FlowStudioRunLog() {
  const { store } = useStudioContext()
  const isCollapsed = useStore(store, (s) => s.logDrawerClosed)
  const run = useStore(store, (s) => s.run)
  const nodes = useStore(store, (s) => s.nodes)
  const selectedNodeId = useStore(store, (s) => s.selectedNodeId)
  const [logHeight, setLogHeight] = useState(190)
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null)

  const labelById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node.data.label])),
    [nodes],
  )

  return (
    <section
      className="ff-fs-log"
      data-collapsed={isCollapsed ? 'true' : 'false'}
      aria-label="Execution log"
      style={{ '--ff-fs-log-height': `${logHeight}px` } as React.CSSProperties}
    >
      {!isCollapsed && (
        <button
          type="button"
          className="ff-fs-log__resizer"
          aria-label="Resize execution log"
          onKeyDown={(event) => {
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              setLogHeight((h) => Math.min(420, h + 24))
            } else if (event.key === 'ArrowDown') {
              event.preventDefault()
              setLogHeight((h) => Math.max(100, h - 24))
            }
          }}
        />
      )}
      <div className="ff-fs-log__head">
        <span>
          Execution log ({run.events.length} events · {statusLabels[run.status]}
          )
        </span>
        <button
          type="button"
          className="ff-fs-chip-btn"
          aria-expanded={!isCollapsed}
          onClick={() => store.getState().toggleLog()}
        >
          {isCollapsed ? 'Expand' : 'Collapse'}
        </button>
      </div>
      <div className="ff-fs-log__body">
        {run.events.length === 0 ? (
          <p className="ff-fs-field__hint" style={{ padding: '8px 12px' }}>
            Press Run workflow to stream execution events here.
          </p>
        ) : (
          <ol className="ff-fs-log__list">
            {run.events.map((event) => {
              const isExpanded = expandedSeq === event.sequence
              return (
                <li
                  key={event.sequence}
                  className="ff-fs-log__row"
                  data-highlighted={
                    event.nodeId && event.nodeId === selectedNodeId
                      ? 'true'
                      : undefined
                  }
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr',
                    gap: 6,
                  }}
                >
                  <button
                    type="button"
                    className="ff-fs-log__row-btn"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedSeq(isExpanded ? null : event.sequence)
                    }
                  >
                    <span>#{event.sequence}</span>
                    <strong>{event.type}</strong>
                    <span>
                      {event.nodeId
                        ? (labelById.get(event.nodeId) ?? event.nodeId)
                        : run.executionId}
                      {event.payload?.reason
                        ? ` — ${String(event.payload.reason)}`
                        : ''}
                    </span>
                  </button>
                  {isExpanded && event.payload && (
                    <pre className="ff-fs-json-pre">
                      {JSON.stringify(event.payload, null, 2)}
                    </pre>
                  )}
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </section>
  )
}

export function FlowStudioLayout() {
  const { store, messages, startRun } = useStudioContext()
  const isPlaygroundOpen = useStore(store, (s) => s.isPlaygroundOpen)
  const chatSessions = useStore(store, (s) => s.chatSessions)
  const activeChatSessionId = useStore(store, (s) => s.activeChatSessionId)

  const handleSendPlayground = async (text: string) => {
    const sessionId = store.getState().activeChatSessionId
    store.getState().appendChatMessage(sessionId, {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    })
    await startRun(undefined, { message: text, sessionId })
    store.getState().appendChatMessage(sessionId, {
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      text: `Started workflow run for "${text}". Inspect the live canvas or approve any waiting review steps.`,
      timestamp: new Date().toISOString(),
    })
  }

  return (
    <>
      <FlowStudioHeader />
      <div className="ff-fs-workspace">
        <FlowStudioPalette />
        <FlowStudioCanvas />
        {isPlaygroundOpen ? (
          <PlaygroundDrawer
            open={isPlaygroundOpen}
            title={messages.playgroundTitle}
            sessions={chatSessions}
            activeSessionId={activeChatSessionId}
            onSelectSession={(id) => store.getState().selectChatSession(id)}
            onCreateSession={() => store.getState().createChatSession()}
            onSendMessage={handleSendPlayground}
            onClose={() => store.getState().togglePlayground()}
          />
        ) : (
          <FlowStudioInspector />
        )}
      </div>
      <FlowStudioRunLog />
    </>
  )
}
