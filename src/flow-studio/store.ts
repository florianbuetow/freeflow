import { createStore } from 'zustand'
import {
  collapseSubflow,
  copyGraphSelection,
  createGraphHistory,
  expandSubflow,
  pasteGraphSelection,
  type GraphClipboard,
  type PortType,
} from '../ui/graphPrimitives'
import {
  applyRunSnapshot,
  createInitialRunViewState,
  reduceRunEvent,
  type RunViewState,
} from './execution'
import { stripRemovedDynamicPortEdges } from './mapping'
import type {
  ChatMessage,
  ChatSession,
  ApprovalDraft,
  LayoutDirection,
  NodeTypeDefinition,
  RunStreamMessage,
  FlowStudioTheme,
  WorkflowDiagram,
  WorkflowEdge,
  WorkflowNode,
} from './types'

interface HistorySnapshot {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  layoutDirection: LayoutDirection
}

export interface FlowStudioStoreState {
  workflowId: string
  workflowName: string
  layoutDirection: LayoutDirection
  envVars: Record<string, string>
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  selectedNodeId: string | null
  theme: FlowStudioTheme
  libraryOpen: boolean
  isPropertiesOpen: boolean
  logDrawerClosed: boolean
  isPlaygroundOpen: boolean
  paletteQuery: string
  activePortFilter: PortType | null
  run: RunViewState
  approvalDrafts: Record<string, ApprovalDraft>
  chatSessions: ChatSession[]
  activeChatSessionId: string
  clipboard: GraphClipboard | null
  canUndo: boolean
  canRedo: boolean
  loadDiagram: (diagram: WorkflowDiagram) => void
  setWorkflowName: (name: string) => void
  setLayoutDirection: (direction: LayoutDirection) => void
  setTheme: (theme: FlowStudioTheme) => void
  toggleLibrary: () => void
  toggleProperties: () => void
  toggleLog: () => void
  togglePlayground: () => void
  storeApprovalDraft: (key: string, draft: ApprovalDraft) => void
  clearApprovalDraft: (key: string) => void
  createChatSession: () => void
  selectChatSession: (sessionId: string) => void
  appendChatMessage: (sessionId: string, message: ChatMessage) => void
  selectNodeOutput: (nodeId: string, outputId: string) => void
  collapseSelectionToSubflow: (label?: string) => void
  expandSelectedSubflow: () => void
  setPaletteQuery: (query: string) => void
  setActivePortFilter: (portType: PortType | null) => void
  selectNode: (nodeId: string | null) => void
  setNodes: (updater: (nodes: WorkflowNode[]) => WorkflowNode[]) => void
  setEdges: (updater: (edges: WorkflowEdge[]) => WorkflowEdge[]) => void
  addNodeFromDefinition: (
    def: NodeTypeDefinition,
    position: { x: number; y: number },
  ) => WorkflowNode
  addStickyNote: (position: { x: number; y: number }) => void
  updateNodeProperties: (nodeId: string, patch: Record<string, unknown>) => void
  updateNodeMeta: (nodeId: string, patch: Partial<WorkflowNode['data']>) => void
  togglePinField: (nodeId: string, fieldKey: string) => void
  toggleExposeInput: (nodeId: string, fieldKey: string) => void
  toggleMinimizeAll: () => void
  deleteSelected: () => void
  copySelected: () => void
  pasteClipboard: () => void
  undo: () => void
  redo: () => void
  applyRunMessage: (message: RunStreamMessage) => void
  resetRun: () => void
  toDiagram: () => WorkflowDiagram
}

export function createFlowStudioStore(initial: WorkflowDiagram) {
  const history = createGraphHistory<HistorySnapshot>(100)
  let idCounter = 100
  const nextId = (prefix: string) => `${prefix}-${++idCounter}`

  return createStore<FlowStudioStoreState>((set, get) => {
    const captureHistory = () => {
      const state = get()
      history.push({
        nodes: state.nodes,
        edges: state.edges,
        layoutDirection: state.layoutDirection,
      })
    }

    return {
      workflowId: initial.id,
      workflowName: initial.name,
      layoutDirection: initial.layoutDirection,
      envVars: { ...initial.envVars },
      nodes: structuredClone(initial.nodes),
      edges: structuredClone(initial.edges),
      selectedNodeId: initial.nodes[0]?.id ?? null,
      theme: 'light',
      libraryOpen: true,
      isPropertiesOpen: true,
      logDrawerClosed: true,
      isPlaygroundOpen: false,
      paletteQuery: '',
      activePortFilter: null,
      run: createInitialRunViewState(),
      approvalDrafts: {},
      chatSessions: [{ id: 'session-1', title: 'Session 1', messages: [] }],
      activeChatSessionId: 'session-1',
      clipboard: null,
      canUndo: false,
      canRedo: false,

      loadDiagram(diagram) {
        history.clear()
        set({
          workflowId: diagram.id,
          workflowName: diagram.name,
          layoutDirection: diagram.layoutDirection,
          envVars: { ...diagram.envVars },
          nodes: structuredClone(diagram.nodes),
          edges: structuredClone(diagram.edges),
          selectedNodeId: diagram.nodes[0]?.id ?? null,
          run: createInitialRunViewState(),
          canUndo: false,
          canRedo: false,
        })
      },

      setWorkflowName: (workflowName) => set({ workflowName }),
      setLayoutDirection: (layoutDirection) => {
        captureHistory()
        set({
          layoutDirection,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        })
      },
      setTheme: (theme) => set({ theme }),
      toggleLibrary: () =>
        set((state) => ({ libraryOpen: !state.libraryOpen })),
      toggleProperties: () =>
        set((state) => ({ isPropertiesOpen: !state.isPropertiesOpen })),
      toggleLog: () =>
        set((state) => ({ logDrawerClosed: !state.logDrawerClosed })),
      togglePlayground: () =>
        set((state) => ({ isPlaygroundOpen: !state.isPlaygroundOpen })),
      storeApprovalDraft: (key, draft) =>
        set((state) => ({
          approvalDrafts: { ...state.approvalDrafts, [key]: draft },
        })),
      clearApprovalDraft: (key) =>
        set((state) => {
          const next = { ...state.approvalDrafts }
          delete next[key]
          return { approvalDrafts: next }
        }),
      createChatSession: () =>
        set((state) => {
          const num = state.chatSessions.length + 1
          const session: ChatSession = {
            id: `session-${num}`,
            title: `Session ${num}`,
            messages: [],
          }
          return {
            chatSessions: [...state.chatSessions, session],
            activeChatSessionId: session.id,
          }
        }),
      selectChatSession: (activeChatSessionId) => set({ activeChatSessionId }),
      appendChatMessage: (sessionId, message) =>
        set((state) => ({
          chatSessions: state.chatSessions.map((session) =>
            session.id === sessionId
              ? { ...session, messages: [...session.messages, message] }
              : session,
          ),
        })),
      selectNodeOutput(nodeId, outputId) {
        captureHistory()
        set((state) => ({
          nodes: state.nodes.map((node) =>
            node.id === nodeId
              ? { ...node, data: { ...node.data, selectedOutput: outputId } }
              : node,
          ),
          edges: state.edges.map((edge) =>
            edge.source === nodeId ? { ...edge, sourceHandle: outputId } : edge,
          ),
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        }))
      },
      collapseSelectionToSubflow(label = 'Subflow') {
        const state = get()
        const selectedIds = new Set(
          state.nodes.filter((n) => n.selected).map((n) => n.id),
        )
        if (selectedIds.size < 2) return
        captureHistory()
        const subflowId = nextId('subflow')
        const collapsed = collapseSubflow({
          nodes: state.nodes,
          edges: state.edges,
          selectedIds,
          subflowId,
          label,
        })
        const mappedNodes = collapsed.nodes.map((n) =>
          n.id === subflowId
            ? ({
                ...n,
                type: 'workflowNode',
                data: {
                  ...n.data,
                  nodeType: 'subflow',
                  label,
                  properties: {},
                },
              } as WorkflowNode)
            : (n as WorkflowNode),
        )
        set({
          nodes: mappedNodes,
          edges: collapsed.edges as WorkflowEdge[],
          selectedNodeId: subflowId,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        })
      },
      expandSelectedSubflow() {
        const state = get()
        if (!state.selectedNodeId) return
        const target = state.nodes.find((n) => n.id === state.selectedNodeId)
        if (!target || !('subflow' in target.data)) return
        captureHistory()
        const expanded = expandSubflow({
          nodes: state.nodes,
          edges: state.edges,
          subflowId: target.id,
        })
        set({
          nodes: expanded.nodes as WorkflowNode[],
          edges: expanded.edges as WorkflowEdge[],
          selectedNodeId: null,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        })
      },
      setPaletteQuery: (paletteQuery) => set({ paletteQuery }),
      setActivePortFilter: (activePortFilter) => set({ activePortFilter }),
      selectNode: (selectedNodeId) =>
        set((state) => ({
          selectedNodeId,
          isPropertiesOpen: selectedNodeId ? true : state.isPropertiesOpen,
        })),

      setNodes: (updater) =>
        set((state) => ({
          nodes: updater(state.nodes),
        })),

      setEdges: (updater) =>
        set((state) => ({
          edges: updater(state.edges),
        })),

      addNodeFromDefinition(def, position) {
        captureHistory()
        const properties: Record<string, unknown> = {}
        const pinnedFields: string[] = []
        for (const field of def.fields) {
          if (field.defaultValue !== undefined) {
            properties[field.key] = structuredClone(field.defaultValue)
          }
          if (field.placement === 'inline') {
            pinnedFields.push(field.key)
          }
        }
        const node: WorkflowNode = {
          id: nextId(def.type),
          type: 'workflowNode',
          position,
          data: {
            nodeType: def.type,
            label: def.label,
            description: def.description,
            isStartNode: def.isStartNode,
            pinnedFields,
            properties,
          },
        }
        set((state) => ({
          nodes: [...state.nodes, node],
          selectedNodeId: node.id,
          isPropertiesOpen: true,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        }))
        return node
      },

      addStickyNote(position) {
        captureHistory()
        const note: WorkflowNode = {
          id: nextId('note'),
          type: 'stickyNote',
          position,
          data: {
            nodeType: 'note',
            label: 'Note',
            properties: {
              text: 'Add workflow documentation or SLA notes here.',
              color: '#fef3c7',
            },
          },
        }
        set((state) => ({
          nodes: [...state.nodes, note],
          selectedNodeId: note.id,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        }))
      },

      updateNodeProperties(nodeId, patch) {
        const state = get()
        const target = state.nodes.find((node) => node.id === nodeId)
        if (!target) return
        const nextProps = { ...target.data.properties, ...patch }
        if (
          JSON.stringify(nextProps) === JSON.stringify(target.data.properties)
        ) {
          return
        }
        captureHistory()
        const nextEdges = stripRemovedDynamicPortEdges(
          state.edges,
          nodeId,
          target.data.properties,
          nextProps,
        )
        set({
          nodes: state.nodes.map((node) =>
            node.id === nodeId
              ? { ...node, data: { ...node.data, properties: nextProps } }
              : node,
          ),
          edges: nextEdges,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        })
      },

      updateNodeMeta(nodeId, patch) {
        captureHistory()
        set((state) => ({
          nodes: state.nodes.map((node) =>
            node.id === nodeId
              ? { ...node, data: { ...node.data, ...patch } }
              : node,
          ),
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        }))
      },

      togglePinField(nodeId, fieldKey) {
        const target = get().nodes.find((node) => node.id === nodeId)
        if (!target) return
        const current = new Set(target.data.pinnedFields ?? [])
        if (current.has(fieldKey)) current.delete(fieldKey)
        else current.add(fieldKey)
        get().updateNodeMeta(nodeId, { pinnedFields: [...current] })
      },

      toggleExposeInput(nodeId, fieldKey) {
        const target = get().nodes.find((node) => node.id === nodeId)
        if (!target) return
        const current = new Set(target.data.exposedInputs ?? [])
        if (current.has(fieldKey)) current.delete(fieldKey)
        else current.add(fieldKey)
        get().updateNodeMeta(nodeId, { exposedInputs: [...current] })
      },

      toggleMinimizeAll() {
        const state = get()
        const anyExpanded = state.nodes.some(
          (node) => node.type !== 'stickyNote' && !node.data.collapsed,
        )
        captureHistory()
        set({
          nodes: state.nodes.map((node) =>
            node.type === 'stickyNote'
              ? node
              : {
                  ...node,
                  data: { ...node.data, collapsed: anyExpanded },
                },
          ),
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        })
      },

      deleteSelected() {
        const state = get()
        if (!state.selectedNodeId) return
        captureHistory()
        const id = state.selectedNodeId
        set({
          nodes: state.nodes.filter((node) => node.id !== id),
          edges: state.edges.filter(
            (edge) => edge.source !== id && edge.target !== id,
          ),
          selectedNodeId: null,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        })
      },

      copySelected() {
        const state = get()
        if (!state.selectedNodeId) return
        const clip = copyGraphSelection(
          state.nodes,
          state.edges,
          new Set([state.selectedNodeId]),
        )
        set({ clipboard: clip })
      },

      pasteClipboard() {
        const state = get()
        if (!state.clipboard || state.clipboard.nodes.length === 0) return
        captureHistory()
        const pasted = pasteGraphSelection(
          state.clipboard,
          { x: 48, y: 48 },
          nextId,
        )
        set({
          nodes: [
            ...state.nodes.map((node) => ({ ...node, selected: false })),
            ...(pasted.nodes as WorkflowNode[]),
          ],
          edges: [...state.edges, ...(pasted.edges as WorkflowEdge[])],
          selectedNodeId: pasted.nodes[0]?.id ?? null,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        })
      },

      undo() {
        const state = get()
        const prev = history.undo({
          nodes: state.nodes,
          edges: state.edges,
          layoutDirection: state.layoutDirection,
        })
        if (!prev) return
        set({
          nodes: prev.nodes,
          edges: prev.edges,
          layoutDirection: prev.layoutDirection,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        })
      },

      redo() {
        const state = get()
        const next = history.redo({
          nodes: state.nodes,
          edges: state.edges,
          layoutDirection: state.layoutDirection,
        })
        if (!next) return
        set({
          nodes: next.nodes,
          edges: next.edges,
          layoutDirection: next.layoutDirection,
          canUndo: history.canUndo(),
          canRedo: history.canRedo(),
        })
      },

      applyRunMessage(message) {
        set((state) => ({
          run:
            message.type === 'run_snapshot'
              ? applyRunSnapshot(message)
              : reduceRunEvent(state.run, message),
          logDrawerClosed: false,
        }))
      },

      resetRun() {
        set({ run: createInitialRunViewState() })
      },

      toDiagram() {
        const state = get()
        return {
          id: state.workflowId,
          name: state.workflowName,
          layoutDirection: state.layoutDirection,
          envVars: { ...state.envVars },
          nodes: state.nodes,
          edges: state.edges,
        }
      },
    }
  })
}

export type FlowStudioStore = ReturnType<typeof createFlowStudioStore>
