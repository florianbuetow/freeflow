import type { ReactNode } from 'react'
import type { Edge, Node } from '../freeflow/types'
import type { PortType } from '../ui/graphPrimitives'

export type FlowStudioTheme = 'light' | 'dark'
export type LayoutDirection = 'RIGHT' | 'DOWN'
export type StepFailureMode = 'fail' | 'continue' | 'errorRoute'

export type FieldKind =
  | 'text'
  | 'textarea'
  | 'prompt'
  | 'number'
  | 'slider'
  | 'boolean'
  | 'select'
  | 'secret'
  | 'keyValue'
  | 'table'
  | 'branches'
  | 'decisionActions'
  | 'outputSchema'
  | 'date'
  | 'time'
  | 'datetime'

export interface FieldOption {
  label: string
  value: string
}

export interface NodeFieldDefinition {
  key: string
  label: string
  kind: FieldKind
  required?: boolean
  defaultValue?: unknown
  placeholder?: string
  description?: string
  min?: number
  max?: number
  step?: number
  placement?: 'inline' | 'panel' | 'advanced'
  allowPinToNode?: boolean
  exposeAsInput?: boolean
  visibleWhen?: (values: Record<string, unknown>) => boolean
  options?:
    | readonly FieldOption[]
    | ((values: Record<string, unknown>) => readonly FieldOption[])
  refreshOnChange?: boolean
  acceptsPortTypes?: readonly PortType[]
}

export interface NodeOutputField {
  key: string
  label: string
  type: 'string' | 'number' | 'boolean' | 'json' | 'date'
  handleId?: string
  handleBucket?: 'settled' | 'success' | 'error'
}

export interface ApprovalChoice {
  id: string
  label: string
  effect: 'resume' | 'reject'
  port: string
  requiresRationale?: boolean
}

export interface DecisionFieldSpec {
  key: string
  label: string
  type: 'string' | 'number' | 'boolean'
  readOnly?: boolean
  required?: boolean
}

export interface ApprovalPrompt {
  version: 1
  title: string
  instructions?: string
  draftSourceStepId?: string
  fields: readonly DecisionFieldSpec[]
  actions: readonly ApprovalChoice[]
}

export interface ApprovalDraft {
  values: Record<string, unknown>
  reason: string
}

export interface DecisionBranch {
  id: string
  label: string
  port: string
  left: string
  operator: 'equals' | 'not_equals' | 'contains' | 'gt' | 'lt'
  right: string
}

export interface NodeTypeDefinition {
  type: string
  label: string
  category: string
  description: string
  accent: 'indigo' | 'emerald' | 'amber' | 'rose' | 'violet' | 'cyan' | 'slate'
  isStartNode?: boolean
  inputPortType?: PortType
  outputPortType?: PortType
  supportsToolMode?: boolean
  deprecatedMessage?: string
  mutuallyExclusiveOutputs?: readonly FieldOption[]
  fields: readonly NodeFieldDefinition[]
  outputSchema?: readonly NodeOutputField[]
  resolveFields?: (
    values: Record<string, unknown>,
    changedKey: string,
  ) => Promise<Partial<Record<string, unknown>>>
}

export interface WorkflowNodeData extends Record<string, unknown> {
  nodeType: string
  label: string
  description?: string
  isStartNode?: boolean
  collapsed?: boolean
  frozen?: boolean
  toolMode?: boolean
  selectedOutput?: string
  pinnedFields?: string[]
  exposedInputs?: string[]
  errorPolicy?: StepFailureMode
  properties: Record<string, unknown>
}

export type WorkflowNode = Node<WorkflowNodeData>
export type WorkflowEdge = Edge<{ isLoop?: boolean; label?: string }>

export interface WorkflowDiagram {
  id: string
  name: string
  layoutDirection: LayoutDirection
  envVars: Record<string, string>
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

export interface WorkflowTemplate {
  id: string
  name: string
  description: string
  diagram: WorkflowDiagram
}

export interface VariableSuggestion {
  id: string
  expression: string
  label: string
  group: string
  type: 'string' | 'number' | 'boolean' | 'json' | 'date'
}

export interface FieldValidationError {
  fieldKey: string
  message: string
}

// Workflow execution contract

export interface ExecutableNode {
  id: string
  type: string
  label?: string
  role?: 'start'
  errorPolicy?: StepFailureMode
  approvalPrompt?: ApprovalPrompt
  frozen?: boolean
  config: Record<string, unknown>
}

export interface ExecutableEdge {
  id: string
  sourceNodeId: string
  targetNodeId: string
  sourceHandle?: string
}

export interface WorkflowDefinition {
  workflowId: string
  nodes: ExecutableNode[]
  edges: ExecutableEdge[]
}

export const executionEndEvents = {
  cancelled: 'run_cancelled',
  completed: 'run_completed',
  failed: 'run_failed',
  incomplete: 'run_incomplete',
} as const

export type FinalRunStatus = keyof typeof executionEndEvents

export type RunPhase =
  'pending' | 'running' | 'waiting' | 'cancelling' | FinalRunStatus

export type RunStatus = RunPhase | 'idle' | 'disconnected'

export type NodeRunLifecycle =
  'idle' | 'running' | 'waiting' | 'completed' | 'failed' | 'skipped'

export interface NodeRunState {
  status: NodeRunLifecycle
  output?: unknown
  error?: { message: string; code?: string }
  nextPort?: string
  durationMs?: number
  tokenUsage?: { inputTokens: number; outputTokens: number }
  skippedReason?: string
  skippedBy?: string
  pausedAt?: string
  attempt: number
}

export interface RunBusinessOutcome {
  value: string
  resolvedBy: string
  nodeId: string
}

export interface RunLogEvent {
  executionId: string
  sequence: number
  timestamp: string
  type:
    | 'run_started'
    | 'step_started'
    | 'step_waiting'
    | 'step_completed'
    | 'step_failed'
    | 'step_skipped'
    | (typeof executionEndEvents)[FinalRunStatus]
  nodeId?: string
  payload?: Record<string, unknown>
}

export interface RunSnapshot {
  type: 'run_snapshot'
  executionId: string
  status: RunPhase
  lastSequence: number
  events: RunLogEvent[]
  workflowSnapshot?: WorkflowDefinition
}

export type RunStreamMessage = RunSnapshot | RunLogEvent

export interface ApprovalSubmission {
  executionId: string
  nodeId: string
  attempt: number
  action: string
  edits?: Record<string, unknown>
  reason?: string
  comment?: string
}

export interface ApprovalRecord {
  action: string
  effect: 'resume' | 'resume-with-edits' | 'reject'
  edits: Record<string, unknown>
  reason?: string
  comment?: string
  resolvedBy: 'human'
}

export type ResolveDecisionRefusalCode =
  'already_resolved' | 'not_waiting' | 'stale_attempt' | 'rejected_decision'

export type ResolveDecisionResult =
  | { ok: true }
  | { ok: false; code: ResolveDecisionRefusalCode; message: string }

export interface StartRunInput {
  workflowId: string
  definition: WorkflowDefinition
  initialInput: Record<string, unknown>
  variables: Record<string, unknown>
  global: Record<string, string>
  stopNodeId?: string
}

export interface StartRunResult {
  executionId: string
  status: 'pending'
}

export interface WorkflowExecutionPort {
  startRun(input: StartRunInput): Promise<StartRunResult>
  cancelRun(executionId: string): Promise<void>
  resolveDecision(input: ApprovalSubmission): Promise<ResolveDecisionResult>
  subscribeRun(
    executionId: string,
    listener: (message: RunStreamMessage) => void,
  ): () => void
}

export interface StudioToolbarFlags {
  workflowName?: boolean
  templates?: boolean
  direction?: boolean
  themeToggle?: boolean
  undoRedo?: boolean
  run?: boolean
  libraryToggle?: boolean
  propertiesToggle?: boolean
  logToggle?: boolean
  playgroundToggle?: boolean
  addNote?: boolean
  minimizeAll?: boolean
  subflow?: boolean
}

export interface FlowStudioPlugin {
  id: string
  renderNodeOverlay?: (
    node: WorkflowNode,
    runState: NodeRunState | undefined,
  ) => ReactNode
  renderNodeFooter?: (
    node: WorkflowNode,
    runState: NodeRunState | undefined,
  ) => ReactNode
  renderHeaderTools?: () => ReactNode
  renderPaletteFooter?: () => ReactNode
  renderPropertiesFooter?: (node: WorkflowNode | null) => ReactNode
}

export interface FlowStudioMessages {
  runWorkflow?: string
  stopRun?: string
  paletteTitle?: string
  inspectorTitle?: string
  playgroundTitle?: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  timestamp: string
}

export interface ChatSession {
  id: string
  title: string
  messages: ChatMessage[]
}
