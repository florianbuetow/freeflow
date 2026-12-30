import { createContext } from 'react'
import type { PortType } from '../ui/graphPrimitives'
import type {
  LayoutDirection,
  NodeRunState,
  NodeTypeDefinition,
  FlowStudioPlugin,
} from './types'

export interface WorkflowNodeRuntimeContextValue {
  nodeTypeMap: ReadonlyMap<string, NodeTypeDefinition>
  layoutDirection: LayoutDirection
  runNodeStates: Record<string, NodeRunState>
  isRunMode: boolean
  activePortFilter: PortType | null
  plugins: readonly FlowStudioPlugin[]
  onRunUpToNode: (nodeId: string) => void
  onSelectDecide: (nodeId: string) => void
  onSelectOutput: (nodeId: string, outputId: string) => void
  onUpdateNote: (
    nodeId: string,
    patch: { text?: string; color?: string },
  ) => void
  onToggleCollapse: (nodeId: string) => void
  onPortFilter: (portType: PortType) => void
}

export const WorkflowNodeRuntimeContext =
  createContext<WorkflowNodeRuntimeContextValue | null>(null)
