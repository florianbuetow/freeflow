import { useCallback, useState } from 'react'
import { EdgeChangeset, NodeChangeset } from './changeset'
import type { Node, Edge } from './types'
export function useNodesState<N extends Node>(initial: N[]) {
  const [nodes, setNodes] = useState(initial)
  const change = useCallback(
    (changes: NodeChangeset<N>) =>
      setNodes((current) => changes.applyTo(current)),
    [],
  )
  return [nodes, setNodes, change] as const
}
export function useEdgesState<E extends Edge>(initial: E[]) {
  const [edges, setEdges] = useState(initial)
  const change = useCallback(
    (changes: EdgeChangeset<E>) =>
      setEdges((current) => changes.applyTo(current)),
    [],
  )
  return [edges, setEdges, change] as const
}
