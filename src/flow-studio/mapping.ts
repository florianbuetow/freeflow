import { hasUncontrolledCycle } from '../ui/graphPrimitives'
import type {
  ApprovalChoice,
  DecisionBranch,
  ApprovalPrompt,
  ExecutableEdge,
  ExecutableNode,
  WorkflowDefinition,
  WorkflowDiagram,
  WorkflowEdge,
  WorkflowNode,
} from './types'

export const ERROR_PORT_ID = 'errorRoute'

export function matchesOutputPort(
  nextPort: string | undefined,
  sourceHandle: string | undefined,
): boolean {
  // A named exit always targets one port. A broadcast excludes the error path.
  return nextPort ? sourceHandle === nextPort : sourceHandle !== ERROR_PORT_ID
}

export function extractDynamicSourceHandles(
  properties: Record<string, unknown>,
): Set<string> {
  const handles = new Set<string>()
  const branches = properties.branches
  if (Array.isArray(branches)) {
    for (const branch of branches) {
      if (
        branch &&
        typeof branch === 'object' &&
        'port' in branch &&
        typeof (branch as DecisionBranch).port === 'string' &&
        (branch as DecisionBranch).port.trim()
      ) {
        handles.add((branch as DecisionBranch).port)
      }
    }
  }
  const approvalPrompt = properties.approvalPrompt
  if (
    approvalPrompt &&
    typeof approvalPrompt === 'object' &&
    'actions' in approvalPrompt &&
    Array.isArray((approvalPrompt as ApprovalPrompt).actions)
  ) {
    for (const action of (approvalPrompt as ApprovalPrompt).actions) {
      if (typeof action.port === 'string' && action.port.trim()) {
        handles.add(action.port)
      }
    }
  }
  return handles
}

export function stripRemovedDynamicPortEdges(
  edges: readonly WorkflowEdge[],
  nodeId: string,
  previousProperties: Record<string, unknown>,
  nextProperties: Record<string, unknown>,
): WorkflowEdge[] {
  const prevHandles = extractDynamicSourceHandles(previousProperties)
  const nextHandles = extractDynamicSourceHandles(nextProperties)
  const removed = new Set<string>()
  for (const handle of prevHandles) {
    if (!nextHandles.has(handle)) removed.add(handle)
  }
  if (removed.size === 0) return [...edges]
  return edges.filter(
    (edge) =>
      !(
        edge.source === nodeId &&
        typeof edge.sourceHandle === 'string' &&
        removed.has(edge.sourceHandle)
      ),
  )
}

function rejectOwnProtoKeys(value: unknown, path = 'root'): void {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      rejectOwnProtoKeys(value[i], `${path}[${i}]`)
    }
    return
  }
  if (value && typeof value === 'object') {
    if (Object.hasOwn(value, '__proto__')) {
      throw new Error(`Forbidden "__proto__" key at ${path}`)
    }
    for (const [key, entry] of Object.entries(value)) {
      rejectOwnProtoKeys(entry, `${path}.${key}`)
    }
  }
}

function validateApprovalPrompt(
  node: WorkflowNode,
  request: ApprovalPrompt,
): void {
  if (node.data.errorPolicy === 'continue') {
    throw new Error(
      `Node "${node.id}" with a approvalPrompt cannot use errorPolicy "continue"`,
    )
  }
  if (!request.actions.length) {
    throw new Error(
      `Node "${node.id}" approvalPrompt must define at least one action`,
    )
  }
  const seenPorts = new Set<string>()
  for (const action of request.actions as readonly ApprovalChoice[]) {
    if (action.effect !== 'resume' && action.effect !== 'reject') {
      throw new Error(
        `Action "${action.id}" on node "${node.id}" has unsupported effect "${String(action.effect)}"`,
      )
    }
    if (!action.port.trim()) {
      throw new Error(
        `Action "${action.id}" on node "${node.id}" needs a non-empty port`,
      )
    }
    if (action.port === ERROR_PORT_ID) {
      throw new Error(
        `Action "${action.id}" cannot use reserved port "${ERROR_PORT_ID}"`,
      )
    }
    if (seenPorts.has(action.port)) {
      throw new Error(
        `Duplicate decision port "${action.port}" on node "${node.id}"`,
      )
    }
    seenPorts.add(action.port)
  }
}

export function validateExecutableDiagram(diagram: WorkflowDiagram): void {
  const workflowNodes = diagram.nodes.filter(
    (node) => node.type !== 'stickyNote',
  )
  const starts = workflowNodes.filter((node) => node.data.isStartNode === true)
  if (starts.length !== 1) {
    throw new Error(
      `Workflow must have exactly one start node (found ${starts.length})`,
    )
  }
  const startId = starts[0].id
  if (diagram.edges.some((edge) => edge.target === startId)) {
    throw new Error(`Start node "${startId}" cannot have incoming edges`)
  }
  const loopEdgeIds = new Set(
    diagram.edges
      .filter((edge) => edge.data?.isLoop === true)
      .map((edge) => edge.id),
  )
  if (hasUncontrolledCycle(workflowNodes, diagram.edges, loopEdgeIds)) {
    throw new Error('Workflow contains an uncontrolled cycle')
  }
}

export function mapDiagramToDefinition(
  diagram: WorkflowDiagram,
): WorkflowDefinition {
  rejectOwnProtoKeys(diagram)
  validateExecutableDiagram(diagram)

  const workflowNodes = diagram.nodes.filter(
    (node) => node.type !== 'stickyNote',
  )
  const nodeIds = new Set(workflowNodes.map((node) => node.id))

  const nodes: ExecutableNode[] = workflowNodes.map((node) => {
    const rawProps = { ...node.data.properties }
    const approvalPrompt = rawProps.approvalPrompt as ApprovalPrompt | undefined
    if (approvalPrompt !== undefined) {
      validateApprovalPrompt(node, approvalPrompt)
      delete rawProps.approvalPrompt
    }
    return {
      id: node.id,
      type: node.data.nodeType,
      label: node.data.label,
      ...(node.data.isStartNode ? { role: 'start' as const } : {}),
      ...(node.data.errorPolicy ? { errorPolicy: node.data.errorPolicy } : {}),
      ...(approvalPrompt ? { approvalPrompt } : {}),
      ...(node.data.frozen ? { frozen: true } : {}),
      config: rawProps,
    }
  })

  const edges: ExecutableEdge[] = diagram.edges
    .filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target))
    .map(
      ({ id, source: sourceNodeId, target: targetNodeId, sourceHandle }) => ({
        id,
        sourceNodeId,
        targetNodeId,
        ...(sourceHandle ? { sourceHandle } : {}),
      }),
    )

  return {
    workflowId: diagram.id,
    nodes,
    edges,
  }
}
