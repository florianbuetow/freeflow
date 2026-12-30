import { createContext, useContext } from 'react'

export type NodeRuntime = {
  nodeId: string
  selected: boolean
  connectable: boolean
  activeHandle?: {
    nodeId: string
    id: string | null
    type: 'source' | 'target'
  } | null
}

export type EdgeRuntime = {
  edgeId: string
  selected: boolean
  x: number
  y: number
}

export const NodeRuntimeContext = createContext<NodeRuntime | null>(null)
export const EdgeRuntimeContext = createContext<EdgeRuntime | null>(null)

export function useNodeId() {
  return useContext(NodeRuntimeContext)?.nodeId ?? null
}

export type ConnectedPorts = {
  source: Set<string>
  target: Set<string>
}

export const ConnectedPortsContext = createContext<ConnectedPorts | undefined>(
  undefined,
)
