import {
  FlowStudioCanvas,
  FlowStudioLayout,
  FlowStudioHeader,
  FlowStudioRunLog,
  FlowStudioPalette,
  FlowStudioInspector,
  FlowStudioRoot,
} from './FlowStudio'

export const FlowStudio = Object.freeze({
  Root: FlowStudioRoot,
  Header: FlowStudioHeader,
  Palette: FlowStudioPalette,
  Canvas: FlowStudioCanvas,
  Inspector: FlowStudioInspector,
  RunLog: FlowStudioRunLog,
  Layout: FlowStudioLayout,
})

export {
  FlowStudioCanvas,
  FlowStudioLayout,
  FlowStudioHeader,
  FlowStudioRunLog,
  FlowStudioPalette,
  FlowStudioInspector,
  FlowStudioRoot,
}
export type { FlowStudioRootProps, WorkflowPersistence } from './FlowStudio'
export {
  applyRunSnapshot,
  createInitialRunViewState,
  createLocalExecutionPort,
  isFinalRunStatus,
  assembleStepInputs,
  reduceRunEvent,
} from './execution'
export type {
  StepRunContext,
  StepRunner,
  StepRunnerMap,
  StepRunnerResult,
  RunViewState,
} from './execution'
export {
  ERROR_PORT_ID,
  extractDynamicSourceHandles,
  matchesOutputPort,
  mapDiagramToDefinition,
  stripRemovedDynamicPortEdges,
  validateExecutableDiagram,
} from './mapping'
export {
  QUOTA_APPROVAL_DIAGRAM,
  STARTER_NODE_TYPES,
  STARTER_TEMPLATES,
  SUPPORT_TRIAGE_DIAGRAM,
  createStarterExecutors,
} from './presets'
export { createFlowStudioStore } from './store'
export type { FlowStudioStore, FlowStudioStoreState } from './store'
export {
  collectVariableSuggestions,
  getUpstreamAncestors,
  isValidWallTime,
  isWholeVariableReference,
  resolveTemplate,
  validateNodeProperties,
} from './variables'
export type { TemplateContext, UpstreamAncestor } from './variables'
export type {
  StudioToolbarFlags,
  ChatMessage,
  ChatSession,
  ApprovalChoice,
  DecisionBranch,
  ApprovalDraft,
  DecisionFieldSpec,
  ApprovalRecord,
  ApprovalPrompt,
  ExecutableEdge,
  ExecutableNode,
  RunLogEvent,
  RunBusinessOutcome,
  RunPhase,
  FieldKind,
  FieldOption,
  FieldValidationError,
  LayoutDirection,
  StepFailureMode,
  NodeFieldDefinition,
  NodeOutputField,
  NodeRunLifecycle,
  NodeRunState,
  NodeTypeDefinition,
  ResolveDecisionRefusalCode,
  ResolveDecisionResult,
  RunSnapshot,
  RunStatus,
  RunStreamMessage,
  StartRunInput,
  StartRunResult,
  ApprovalSubmission,
  FinalRunStatus,
  VariableSuggestion,
  FlowStudioMessages,
  FlowStudioPlugin,
  FlowStudioTheme,
  WorkflowDefinition,
  WorkflowDiagram,
  WorkflowEdge,
  WorkflowExecutionPort,
  WorkflowNode,
  WorkflowNodeData,
  WorkflowTemplate,
} from './types'
