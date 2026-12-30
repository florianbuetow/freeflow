import { matchesOutputPort, ERROR_PORT_ID } from './mapping'
import { executionEndEvents } from './types'
import type {
  ApprovalRecord,
  ExecutableNode,
  RunLogEvent,
  RunBusinessOutcome,
  RunPhase,
  NodeRunState,
  ResolveDecisionResult,
  RunSnapshot,
  RunStatus,
  RunStreamMessage,
  StartRunInput,
  StartRunResult,
  ApprovalSubmission,
  FinalRunStatus,
  WorkflowDefinition,
  WorkflowExecutionPort,
} from './types'

export interface StepRunContext {
  workflowId: string
  executionId: string
  initialInput: Record<string, unknown>
  nodeOutputs: Record<string, unknown>
  variables: Record<string, unknown>
  global: Record<string, string>
}

export type StepRunnerResult =
  | {
      output: unknown
      nextPort?: string
      tokenUsage?: { inputTokens: number; outputTokens: number }
      outcome?: RunBusinessOutcome
    }
  | { waiting: true }

export type StepRunner = (
  node: ExecutableNode,
  context: StepRunContext,
) => Promise<StepRunnerResult> | StepRunnerResult

export type StepRunnerMap = Record<string, StepRunner>

export interface RunViewState {
  executionId: string | null
  status: RunStatus
  lastSequence: number
  nodeStates: Record<string, NodeRunState>
  events: RunLogEvent[]
  outcome: RunBusinessOutcome | null
  deadEnds: Array<{ nodeId: string; port: string }>
  errorMessage: string | null
}

export function createInitialRunViewState(): RunViewState {
  return {
    executionId: null,
    status: 'idle',
    lastSequence: 0,
    nodeStates: {},
    events: [],
    outcome: null,
    deadEnds: [],
    errorMessage: null,
  }
}

export function isFinalRunStatus(status: RunStatus): status is FinalRunStatus {
  return Object.hasOwn(executionEndEvents, status)
}

function settleInFlightNodes(
  nodeStates: Record<string, NodeRunState>,
): Record<string, NodeRunState> {
  const next: Record<string, NodeRunState> = {}
  for (const [id, state] of Object.entries(nodeStates)) {
    next[id] =
      state.status === 'running' || state.status === 'waiting'
        ? { ...state, status: 'idle' }
        : state
  }
  return next
}

export function reduceRunEvent(
  state: RunViewState,
  event: RunLogEvent,
): RunViewState {
  if (event.sequence <= state.lastSequence) return state

  const nextEvents = [...state.events, event]
  const nextNodeStates = { ...state.nodeStates }
  let nextStatus: RunStatus = state.status
  let nextOutcome = state.outcome
  let nextDeadEnds = state.deadEnds
  let nextError = state.errorMessage

  const nodeId = event.nodeId
  const prevNode: NodeRunState = (nodeId
    ? nextNodeStates[nodeId]
    : undefined) ?? {
    status: 'idle',
    attempt: 0,
  }

  switch (event.type) {
    case 'run_started':
      nextStatus = 'running'
      break
    case 'step_started':
      if (nodeId) {
        nextNodeStates[nodeId] = {
          ...prevNode,
          status: 'running',
          error: undefined,
        }
      }
      if (!isFinalRunStatus(nextStatus)) nextStatus = 'running'
      break
    case 'step_waiting':
      if (nodeId) {
        nextNodeStates[nodeId] = {
          ...prevNode,
          status: 'waiting',
          pausedAt: event.timestamp,
          attempt: prevNode.attempt + 1,
        }
      }
      break
    case 'step_completed':
      if (nodeId) {
        nextNodeStates[nodeId] = {
          ...prevNode,
          status: 'completed',
          output: event.payload?.output,
          nextPort:
            typeof event.payload?.nextPort === 'string'
              ? event.payload.nextPort
              : undefined,
          durationMs:
            typeof event.payload?.durationMs === 'number'
              ? event.payload.durationMs
              : undefined,
          tokenUsage: event.payload?.tokenUsage as
            { inputTokens: number; outputTokens: number } | undefined,
        }
      }
      break
    case 'step_failed':
      if (nodeId) {
        nextNodeStates[nodeId] = {
          ...prevNode,
          status: 'failed',
          error: event.payload?.error as { message: string; code?: string },
          nextPort:
            typeof event.payload?.nextPort === 'string'
              ? event.payload.nextPort
              : undefined,
        }
      }
      break
    case 'step_skipped':
      if (nodeId) {
        nextNodeStates[nodeId] = {
          ...prevNode,
          status: 'skipped',
          skippedReason:
            typeof event.payload?.reason === 'string'
              ? event.payload.reason
              : 'inactive_branch',
          skippedBy:
            typeof event.payload?.skippedBy === 'string'
              ? event.payload.skippedBy
              : undefined,
        }
      }
      break
    case 'run_completed':
      nextStatus = 'completed'
      nextOutcome =
        (event.payload?.outcome as RunBusinessOutcome | undefined) ?? null
      break
    case 'run_incomplete':
      nextStatus = 'incomplete'
      nextDeadEnds =
        (event.payload?.deadEnds as Array<{ nodeId: string; port: string }>) ??
        []
      break
    case 'run_failed':
      nextStatus = 'failed'
      nextError =
        typeof event.payload?.error === 'string'
          ? event.payload.error
          : 'Execution failed'
      break
    case 'run_cancelled':
      nextStatus = 'cancelled'
      break
  }

  const hasWaiting = Object.values(nextNodeStates).some(
    (item) => item.status === 'waiting',
  )
  const settledNodes = isFinalRunStatus(nextStatus)
    ? settleInFlightNodes(nextNodeStates)
    : nextNodeStates

  if (!isFinalRunStatus(nextStatus)) {
    nextStatus = hasWaiting ? 'waiting' : 'running'
  }

  return {
    executionId: event.executionId,
    status: nextStatus,
    lastSequence: event.sequence,
    nodeStates: settledNodes,
    events: nextEvents,
    outcome: nextOutcome,
    deadEnds: nextDeadEnds,
    errorMessage: nextError,
  }
}

export function applyRunSnapshot(snapshot: RunSnapshot): RunViewState {
  let state: RunViewState = {
    ...createInitialRunViewState(),
    executionId: snapshot.executionId,
    status: snapshot.status,
  }
  for (const event of snapshot.events) {
    state = reduceRunEvent(state, event)
  }
  return state
}

export function assembleStepInputs(
  events: readonly RunLogEvent[],
  nodeId: string,
): { config: Record<string, unknown>; nodeOutputs: Record<string, unknown> } {
  let config: Record<string, unknown> = {}
  let visibleNodeIds: string[] = []
  const outputs: Record<string, unknown> = {}

  for (const event of events) {
    if (event.type === 'step_completed' && event.nodeId) {
      outputs[event.nodeId] = event.payload?.output
    } else if (event.type === 'step_failed' && event.nodeId) {
      outputs[event.nodeId] = { error: event.payload?.error }
    } else if (event.type === 'step_started' && event.nodeId === nodeId) {
      config = (event.payload?.config as Record<string, unknown>) ?? {}
      visibleNodeIds =
        (event.payload?.visibleNodeIds as string[] | undefined) ?? []
      break
    }
  }

  const scoped: Record<string, unknown> = {}
  for (const visibleId of visibleNodeIds) {
    if (Object.hasOwn(outputs, visibleId)) {
      scoped[visibleId] = outputs[visibleId]
    }
  }
  return { config, nodeOutputs: scoped }
}

interface DecisionResolution {
  output: ApprovalRecord
  nextPort: string
  outcome?: RunBusinessOutcome
}

interface PendingWait {
  node: ExecutableNode
  attempt: number
  settled: boolean
  resolve: (resolution: DecisionResolution) => void
  reject: (reason: Error) => void
}

interface ActiveRun {
  executionId: string
  definition: WorkflowDefinition
  status: RunPhase
  sequence: number
  events: RunLogEvent[]
  listeners: Set<(msg: RunStreamMessage) => void>
  cancelled: boolean
  waits: Map<string, PendingWait>
}

function collectAllowedSubgraph(
  definition: WorkflowDefinition,
  stopNodeId: string | undefined,
): Set<string> | null {
  if (!stopNodeId) return null
  const incoming = new Map<string, string[]>()
  for (const edge of definition.edges) {
    const list = incoming.get(edge.targetNodeId) ?? []
    list.push(edge.sourceNodeId)
    incoming.set(edge.targetNodeId, list)
  }
  const allowed = new Set<string>([stopNodeId])
  const queue = [stopNodeId]
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const parent of incoming.get(current) ?? []) {
      if (!allowed.has(parent)) {
        allowed.add(parent)
        queue.push(parent)
      }
    }
  }
  return allowed
}

export function createLocalExecutionPort(
  executors: StepRunnerMap,
): WorkflowExecutionPort {
  const runs = new Map<string, ActiveRun>()
  const frozenCache = new Map<
    string,
    { output: unknown; nextPort?: string; outcome?: RunBusinessOutcome }
  >()
  let runCounter = 0

  const emit = (
    run: ActiveRun,
    type: RunLogEvent['type'],
    payload?: Record<string, unknown>,
    nodeId?: string,
  ) => {
    run.sequence += 1
    const event: RunLogEvent = {
      executionId: run.executionId,
      sequence: run.sequence,
      timestamp: new Date().toISOString(),
      type,
      ...(nodeId ? { nodeId } : {}),
      ...(payload ? { payload } : {}),
    }
    run.events.push(event)
    for (const listener of run.listeners) {
      listener(event)
    }
  }

  const executeRun = async (run: ActiveRun, input: StartRunInput) => {
    const definition = run.definition
    const allowed = collectAllowedSubgraph(definition, input.stopNodeId)
    const activeNodes = allowed
      ? definition.nodes.filter((n) => allowed.has(n.id))
      : definition.nodes
    const activeIds = new Set(activeNodes.map((n) => n.id))
    const activeEdges = definition.edges.filter(
      (e) => activeIds.has(e.sourceNodeId) && activeIds.has(e.targetNodeId),
    )

    const nodeById = new Map(activeNodes.map((n) => [n.id, n]))
    const outgoing = new Map<string, typeof activeEdges>()
    const remainingUpstream = new Map<string, number>()
    const activeIncomingEdges = new Map<string, number>()
    const skipSource = new Map<string, string>()

    for (const node of activeNodes) {
      outgoing.set(node.id, [])
      remainingUpstream.set(node.id, 0)
      activeIncomingEdges.set(node.id, 0)
    }
    for (const edge of activeEdges) {
      outgoing.get(edge.sourceNodeId)!.push(edge)
      remainingUpstream.set(
        edge.targetNodeId,
        (remainingUpstream.get(edge.targetNodeId) ?? 0) + 1,
      )
    }

    run.status = 'running'
    emit(run, 'run_started', { workflowId: input.workflowId })

    const nodeOutputs: Record<string, unknown> = {}
    const deadEnds: Array<{ nodeId: string; port: string }> = []
    let businessResult: RunBusinessOutcome | undefined
    const completed = new Set<string>()
    const skipped = new Set<string>()

    let ready = activeNodes
      .filter((n) => (remainingUpstream.get(n.id) ?? 0) === 0)
      .map((n) => n.id)

    while (ready.length > 0 && !run.cancelled) {
      const wave = [...ready]
      ready = []
      const visibleSnapshot = Object.keys(nodeOutputs)
      const waveOutputs = { ...nodeOutputs }
      let waveFailed: string | null = null

      const waveResults = await Promise.all(
        wave.map(async (nodeId) => {
          if (run.cancelled) return null
          const node = nodeById.get(nodeId)!
          const startedAt = Date.now()
          emit(
            run,
            'step_started',
            { config: node.config, visibleNodeIds: visibleSnapshot },
            nodeId,
          )

          const cacheKey = `${input.workflowId}:${nodeId}`
          if (node.frozen && frozenCache.has(cacheKey)) {
            const cached = frozenCache.get(cacheKey)!
            emit(
              run,
              'step_completed',
              {
                output: cached.output,
                durationMs: 0,
                cached: true,
                ...(cached.nextPort ? { nextPort: cached.nextPort } : {}),
              },
              nodeId,
            )
            return {
              nodeId,
              output: cached.output,
              nextPort: cached.nextPort,
              outcome: cached.outcome,
              failed: false,
            }
          }

          if (!Object.hasOwn(executors, node.type)) {
            const message = `No executor registered for node type "${node.type}"`
            emit(run, 'step_failed', { error: { message } }, nodeId)
            return { nodeId, failed: true, errorMessage: message }
          }

          try {
            let result = await executors[node.type](node, {
              workflowId: input.workflowId,
              executionId: run.executionId,
              initialInput: input.initialInput,
              nodeOutputs: waveOutputs,
              variables: input.variables,
              global: input.global,
            })

            if ('waiting' in result) {
              const previousAttempt = run.waits.get(nodeId)?.attempt ?? 0
              const attempt = previousAttempt + 1
              const waitPromise = new Promise<DecisionResolution>(
                (resolve, reject) => {
                  run.waits.set(nodeId, {
                    node,
                    attempt,
                    settled: false,
                    resolve,
                    reject,
                  })
                },
              )
              run.status = 'waiting'
              emit(run, 'step_waiting', { attempt }, nodeId)
              result = await waitPromise
              if (run.cancelled) return null
              run.status = 'running'
            } else {
              if (run.cancelled) return null
              if (node.frozen) {
                frozenCache.set(cacheKey, {
                  output: result.output,
                  nextPort: result.nextPort,
                  outcome: result.outcome,
                })
              }
            }

            const { output, nextPort, tokenUsage, outcome } = result
            emit(
              run,
              'step_completed',
              {
                output,
                durationMs: Date.now() - startedAt,
                ...(nextPort ? { nextPort } : {}),
                ...(tokenUsage ? { tokenUsage } : {}),
              },
              nodeId,
            )
            return { nodeId, output, nextPort, outcome, failed: false }
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            const policy = node.errorPolicy ?? 'fail'
            if (policy === 'continue') {
              const errOutput = { error: { message } }
              emit(run, 'step_failed', { error: { message } }, nodeId)
              return { nodeId, output: errOutput, failed: false }
            }
            if (policy === 'errorRoute') {
              emit(
                run,
                'step_failed',
                { error: { message }, nextPort: ERROR_PORT_ID },
                nodeId,
              )
              return {
                nodeId,
                output: { error: { message } },
                nextPort: ERROR_PORT_ID,
                failed: false,
              }
            }
            emit(run, 'step_failed', { error: { message } }, nodeId)
            return { nodeId, failed: true, errorMessage: message }
          }
        }),
      )

      if (run.cancelled) break

      const skipQueue: Array<{ nodeId: string; reason: string; by?: string }> =
        []

      for (const item of waveResults) {
        if (!item) continue
        if (item.failed) {
          waveFailed = item.errorMessage ?? 'Node execution failed'
          continue
        }
        completed.add(item.nodeId)
        nodeOutputs[item.nodeId] = item.output
        if (item.outcome && !businessResult) {
          businessResult = item.outcome
        }

        const edges = outgoing.get(item.nodeId) ?? []
        let routedCount = 0
        for (const edge of edges) {
          const routed = matchesOutputPort(item.nextPort, edge.sourceHandle)
          const remaining = (remainingUpstream.get(edge.targetNodeId) ?? 1) - 1
          remainingUpstream.set(edge.targetNodeId, remaining)
          if (routed) {
            routedCount += 1
            activeIncomingEdges.set(
              edge.targetNodeId,
              (activeIncomingEdges.get(edge.targetNodeId) ?? 0) + 1,
            )
          } else if (!skipSource.has(edge.targetNodeId)) {
            skipSource.set(edge.targetNodeId, item.nodeId)
          }

          if (remaining === 0) {
            if ((activeIncomingEdges.get(edge.targetNodeId) ?? 0) > 0) {
              ready.push(edge.targetNodeId)
            } else {
              skipQueue.push({
                nodeId: edge.targetNodeId,
                reason:
                  edge.sourceHandle === ERROR_PORT_ID
                    ? 'unused_error_path'
                    : 'inactive_branch',
                by: skipSource.get(edge.targetNodeId),
              })
            }
          }
        }

        if (
          item.nextPort &&
          !item.outcome &&
          routedCount === 0 &&
          !input.stopNodeId
        ) {
          deadEnds.push({ nodeId: item.nodeId, port: item.nextPort })
        }
      }

      while (skipQueue.length > 0) {
        const entry = skipQueue.shift()!
        if (skipped.has(entry.nodeId) || completed.has(entry.nodeId)) continue
        skipped.add(entry.nodeId)
        emit(
          run,
          'step_skipped',
          {
            reason: entry.reason,
            ...(entry.by ? { skippedBy: entry.by } : {}),
          },
          entry.nodeId,
        )
        for (const edge of outgoing.get(entry.nodeId) ?? []) {
          const remaining = (remainingUpstream.get(edge.targetNodeId) ?? 1) - 1
          remainingUpstream.set(edge.targetNodeId, remaining)
          if (remaining === 0) {
            if ((activeIncomingEdges.get(edge.targetNodeId) ?? 0) > 0) {
              ready.push(edge.targetNodeId)
            } else {
              skipQueue.push({
                nodeId: edge.targetNodeId,
                reason: 'parent_skipped',
                by: entry.by ?? entry.nodeId,
              })
            }
          }
        }
      }

      if (waveFailed) {
        run.status = 'failed'
        emit(run, executionEndEvents[run.status], { error: waveFailed })
        return
      }
    }

    if (run.cancelled) {
      run.status = 'cancelled'
      emit(run, executionEndEvents[run.status], { reason: 'Cancelled by user' })
      return
    }

    if (deadEnds.length > 0) {
      run.status = 'incomplete'
      emit(run, executionEndEvents[run.status], { deadEnds })
      return
    }

    run.status = 'completed'
    emit(run, executionEndEvents[run.status], {
      result: nodeOutputs,
      ...(businessResult ? { outcome: businessResult } : {}),
    })
  }

  return {
    async startRun(input): Promise<StartRunResult> {
      const executionId = `run-${++runCounter}`
      const run: ActiveRun = {
        executionId,
        definition: structuredClone(input.definition),
        status: 'pending',
        sequence: 0,
        events: [],
        listeners: new Set(),
        cancelled: false,
        waits: new Map(),
      }
      runs.set(executionId, run)
      queueMicrotask(() => {
        void executeRun(run, input)
      })
      return { executionId, status: 'pending' }
    },

    async cancelRun(executionId): Promise<void> {
      const run = runs.get(executionId)
      if (!run || isFinalRunStatus(run.status)) return
      run.cancelled = true
      run.status = 'cancelling'
      for (const wait of run.waits.values()) {
        if (!wait.settled) {
          wait.settled = true
          wait.reject(new Error('Run cancelled'))
        }
      }
    },

    async resolveDecision(
      input: ApprovalSubmission,
    ): Promise<ResolveDecisionResult> {
      const run = runs.get(input.executionId)
      if (!run) {
        return {
          ok: false,
          code: 'not_waiting',
          message: `Execution "${input.executionId}" not found`,
        }
      }
      const wait = run.waits.get(input.nodeId)
      if (!wait) {
        return {
          ok: false,
          code: 'not_waiting',
          message: `Node "${input.nodeId}" is not waiting for a decision`,
        }
      }
      if (wait.settled) {
        return {
          ok: false,
          code: 'already_resolved',
          message: 'A decision was already recorded for this step',
        }
      }
      if (wait.attempt !== input.attempt) {
        return {
          ok: false,
          code: 'stale_attempt',
          message: `Expected attempt ${wait.attempt}, received ${input.attempt}`,
        }
      }
      const request = wait.node.approvalPrompt
      if (!request) {
        return {
          ok: false,
          code: 'rejected_decision',
          message: 'Node has no approvalPrompt schema',
        }
      }
      const action = request.actions.find((item) => item.id === input.action)
      if (!action) {
        return {
          ok: false,
          code: 'rejected_decision',
          message: `Unknown decision action "${input.action}"`,
        }
      }
      if (action.requiresRationale && !input.reason?.trim()) {
        return {
          ok: false,
          code: 'rejected_decision',
          message: `Action "${action.label}" requires a reason`,
        }
      }

      const edits = input.edits ?? {}
      const readOnlyKeys = new Set(
        request.fields.filter((f) => f.readOnly).map((f) => f.key),
      )
      for (const editKey of Object.keys(edits)) {
        if (readOnlyKeys.has(editKey)) {
          return {
            ok: false,
            code: 'rejected_decision',
            message: `Field "${editKey}" is read-only and cannot be edited`,
          }
        }
      }

      const hasEdits = Object.keys(edits).length > 0
      if (action.effect === 'reject' && hasEdits) {
        return {
          ok: false,
          code: 'rejected_decision',
          message: 'Edits are only allowed on resume actions',
        }
      }

      const record: ApprovalRecord = {
        action: action.id,
        effect:
          action.effect === 'reject'
            ? 'reject'
            : hasEdits
              ? 'resume-with-edits'
              : 'resume',
        edits,
        ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
        ...(input.comment?.trim() ? { comment: input.comment.trim() } : {}),
        resolvedBy: 'human',
      }

      wait.settled = true
      wait.resolve({
        output: record,
        nextPort: action.port,
        ...(action.effect === 'reject'
          ? {
              outcome: {
                value: 'rejected',
                resolvedBy: 'human',
                nodeId: input.nodeId,
              },
            }
          : {}),
      })
      return { ok: true }
    },

    subscribeRun(executionId, listener) {
      const run = runs.get(executionId)
      if (!run) {
        throw new Error(`Unknown execution "${executionId}"`)
      }
      const snapshot: RunSnapshot = {
        type: 'run_snapshot',
        executionId: run.executionId,
        status: run.status,
        lastSequence: run.sequence,
        events: [...run.events],
        workflowSnapshot: run.definition,
      }
      listener(snapshot)
      run.listeners.add(listener)
      return () => {
        run.listeners.delete(listener)
      }
    },
  }
}
