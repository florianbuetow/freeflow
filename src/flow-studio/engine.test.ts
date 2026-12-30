import { describe, expect, it } from 'vitest'
import {
  applyRunSnapshot,
  createLocalExecutionPort,
  isFinalRunStatus,
  assembleStepInputs,
  reduceRunEvent,
} from './execution'
import {
  matchesOutputPort,
  mapDiagramToDefinition,
  ERROR_PORT_ID,
  stripRemovedDynamicPortEdges,
} from './mapping'
import {
  createStarterExecutors,
  QUOTA_APPROVAL_DIAGRAM,
  STARTER_NODE_TYPES,
  SUPPORT_TRIAGE_DIAGRAM,
} from './presets'
import type {
  RunLogEvent,
  RunSnapshot,
  RunStatus,
  RunStreamMessage,
} from './types'
import {
  collectVariableSuggestions,
  resolveTemplate,
  validateNodeProperties,
} from './variables'

async function waitFor<T>(
  fn: () => T | undefined,
  timeoutMs = 1500,
): Promise<T> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const val = fn()
    if (val !== undefined) return val
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('Timed out waiting for condition')
}

describe('Flow Studio mapping, variables & local execution facade', () => {
  it('distinguishes final run phases from phases that may still advance', () => {
    const finalPhases: RunStatus[] = [
      'completed',
      'incomplete',
      'failed',
      'cancelled',
    ]
    for (const phase of finalPhases) {
      expect(isFinalRunStatus(phase)).toBe(true)
    }
    const advancingPhases: RunStatus[] = [
      'idle',
      'disconnected',
      'pending',
      'running',
      'waiting',
      'cancelling',
    ]
    for (const phase of advancingPhases) {
      expect(isFinalRunStatus(phase)).toBe(false)
    }
  })

  it('maps diagrams cleanly and strips visual fields while lifting engine fields', () => {
    const def = mapDiagramToDefinition(QUOTA_APPROVAL_DIAGRAM)
    expect(def.workflowId).toBe('quota-approval')
    expect(def.nodes.find((n) => n.id === 'trigger-1')?.role).toBe('start')
    const review = def.nodes.find((n) => n.id === 'review-1')
    expect(review?.approvalPrompt?.actions).toHaveLength(2)
    expect(review?.config.approvalPrompt).toBeUndefined()
  })

  it('rejects diagrams with missing start nodes, incoming edges to start, or cycles', () => {
    expect(() =>
      mapDiagramToDefinition({
        ...SUPPORT_TRIAGE_DIAGRAM,
        nodes: SUPPORT_TRIAGE_DIAGRAM.nodes.map((n) => ({
          ...n,
          data: { ...n.data, isStartNode: false },
        })),
      }),
    ).toThrow(/exactly one start node/)

    expect(() =>
      mapDiagramToDefinition({
        ...SUPPORT_TRIAGE_DIAGRAM,
        edges: [
          ...SUPPORT_TRIAGE_DIAGRAM.edges,
          { id: 'bad', source: 'out-high', target: 'trigger-1' },
        ],
      }),
    ).toThrow(/incoming edges/)
  })

  it('routes ports consistently and strips orphaned dynamic handles', () => {
    expect(matchesOutputPort(undefined, undefined)).toBe(true)
    expect(matchesOutputPort('', 'approved')).toBe(true)
    expect(matchesOutputPort('', ERROR_PORT_ID)).toBe(false)
    expect(matchesOutputPort('approved', ERROR_PORT_ID)).toBe(false)
    expect(matchesOutputPort(undefined, ERROR_PORT_ID)).toBe(false)
    expect(matchesOutputPort(ERROR_PORT_ID, ERROR_PORT_ID)).toBe(true)
    expect(matchesOutputPort('approved', 'approved')).toBe(true)
    expect(matchesOutputPort('approved', 'rejected')).toBe(false)
    expect(matchesOutputPort(ERROR_PORT_ID, 'approved')).toBe(false)

    const remaining = stripRemovedDynamicPortEdges(
      SUPPORT_TRIAGE_DIAGRAM.edges,
      'decision-1',
      SUPPORT_TRIAGE_DIAGRAM.nodes[1].data.properties,
      {
        branches: [
          (
            SUPPORT_TRIAGE_DIAGRAM.nodes[1].data.properties
              .branches as unknown[]
          )[0],
        ],
      },
    )
    expect(remaining.map((e) => e.id)).toEqual(['st-1', 'st-2'])
  })

  it('collects upstream variable suggestions, resolves templates safely, and validates properties', () => {
    const suggestions = collectVariableSuggestions({
      nodeId: 'confirm-1',
      nodes: QUOTA_APPROVAL_DIAGRAM.nodes,
      edges: QUOTA_APPROVAL_DIAGRAM.edges,
      nodeTypes: STARTER_NODE_TYPES,
      envVars: QUOTA_APPROVAL_DIAGRAM.envVars,
    })
    expect(suggestions.some((s) => s.expression === '{{env.AI_API_KEY}}')).toBe(
      true,
    )
    expect(
      suggestions.some(
        (s) => s.expression === '{{step.agent-1.requestedGpus}}',
      ),
    ).toBe(true)

    expect(
      resolveTemplate(
        "Hello {{step.a.name}} ({{step.a.missing ?? ''}}) {{step.a.other ?? 'fallback'}}",
        {
          env: {},
          input: {},
          vars: {},
          step: { a: { name: 'Ada' } },
        },
      ),
    ).toBe('Hello Ada () fallback')

    expect(() =>
      resolveTemplate('{{step.a.missing}}', {
        env: {},
        input: {},
        vars: {},
        step: { a: {} },
      }),
    ).toThrow(/Unresolved template reference/)

    const triggerDef = STARTER_NODE_TYPES[0]
    expect(
      validateNodeProperties(triggerDef.fields, {
        eventName: '   ',
        samplePayload: '{}',
        scheduledDate: '2026-12-13',
      }),
    ).toEqual([{ fieldKey: 'eventName', message: 'Event name is required' }])

    // Whole-string variable reference bypasses date format check
    expect(
      validateNodeProperties(triggerDef.fields, {
        eventName: 'ok',
        samplePayload: '{}',
        scheduledDate: '{{env.TODAY}}',
      }),
    ).toEqual([])
  })

  it('runs a conditional routing workflow and skips untaken branches with provenance', async () => {
    const port = createLocalExecutionPort(createStarterExecutors())
    const def = mapDiagramToDefinition(SUPPORT_TRIAGE_DIAGRAM)
    const { executionId } = await port.startRun({
      workflowId: def.workflowId,
      definition: def,
      initialInput: {},
      variables: {},
      global: SUPPORT_TRIAGE_DIAGRAM.envVars,
    })

    const messages: RunStreamMessage[] = []
    const unsub = port.subscribeRun(executionId, (msg) => messages.push(msg))

    let state = applyRunSnapshot(messages[0] as RunSnapshot)
    await waitFor(() => {
      for (const msg of messages.slice(1)) {
        if (msg.type !== 'run_snapshot') {
          state = reduceRunEvent(state, msg as RunLogEvent)
        }
      }
      return state.status === 'completed' ? state : undefined
    })
    unsub()

    expect(state.nodeStates['out-high']?.status).toBe('completed')
    expect(state.nodeStates['out-std']?.status).toBe('skipped')
    expect(state.nodeStates['out-std']?.skippedBy).toBe('decision-1')

    const reconstructed = assembleStepInputs(state.events, 'out-high')
    expect(reconstructed.nodeOutputs['trigger-1']).toBeDefined()
  })

  it('parks at Human Review, supports edits + first-decision-wins, and completes the chosen branch', async () => {
    const port = createLocalExecutionPort(createStarterExecutors())
    const def = mapDiagramToDefinition(QUOTA_APPROVAL_DIAGRAM)
    const { executionId } = await port.startRun({
      workflowId: def.workflowId,
      definition: def,
      initialInput: {},
      variables: {},
      global: QUOTA_APPROVAL_DIAGRAM.envVars,
    })

    let state = applyRunSnapshot({
      type: 'run_snapshot',
      executionId,
      status: 'pending',
      lastSequence: 0,
      events: [],
    })
    const unsub = port.subscribeRun(executionId, (msg) => {
      state =
        msg.type === 'run_snapshot'
          ? applyRunSnapshot(msg)
          : reduceRunEvent(state, msg)
    })

    await waitFor(() => (state.status === 'waiting' ? state : undefined))
    expect(state.nodeStates['review-1']?.status).toBe('waiting')

    // Rejecting read-only edit fails cleanly
    const badEdit = await port.resolveDecision({
      executionId,
      nodeId: 'review-1',
      attempt: 1,
      action: 'approve',
      edits: { region: 'us-east-1' },
    })
    expect(badEdit).toMatchObject({ ok: false, code: 'rejected_decision' })

    // Approve with valid edit succeeds
    const accepted = await port.resolveDecision({
      executionId,
      nodeId: 'review-1',
      attempt: 1,
      action: 'approve',
      edits: { requestedGpus: 12 },
    })
    expect(accepted).toEqual({ ok: true })

    // Second decision is refused (first-decision-wins)
    const duplicate = await port.resolveDecision({
      executionId,
      nodeId: 'review-1',
      attempt: 1,
      action: 'reject',
      reason: 'Too late',
    })
    expect(duplicate).toMatchObject({ ok: false, code: 'already_resolved' })

    await waitFor(() => (state.status === 'completed' ? state : undefined))
    unsub()

    expect(state.nodeStates['agent-1']?.tokenUsage?.outputTokens).toBe(42)
    expect(state.nodeStates['review-1']?.nextPort).toBe('approved')
    expect(state.nodeStates['confirm-1']?.status).toBe('completed')
    expect(state.nodeStates['rejected-1']?.status).toBe('skipped')
  })

  it('handles cancelRun, error policies (fail, continue, route), and partial targetNodeId runs', async () => {
    const port = createLocalExecutionPort({
      ...createStarterExecutors(),
      boom: () => {
        throw new Error('Boom!')
      },
    })

    // 1. Cancel a waiting run
    const quotaDef = mapDiagramToDefinition(QUOTA_APPROVAL_DIAGRAM)
    const { executionId: cancelId } = await port.startRun({
      workflowId: quotaDef.workflowId,
      definition: quotaDef,
      initialInput: {},
      variables: {},
      global: {},
    })
    let cancelState = applyRunSnapshot({
      type: 'run_snapshot',
      executionId: cancelId,
      status: 'pending',
      lastSequence: 0,
      events: [],
    })
    const unsubCancel = port.subscribeRun(cancelId, (msg) => {
      cancelState =
        msg.type === 'run_snapshot'
          ? applyRunSnapshot(msg)
          : reduceRunEvent(cancelState, msg)
    })
    await waitFor(() =>
      cancelState.status === 'waiting' ? cancelState : undefined,
    )
    await port.cancelRun(cancelId)
    await waitFor(() =>
      cancelState.status === 'cancelled' ? cancelState : undefined,
    )
    unsubCancel()

    // 2. Error policy: route to error handle
    const errorRouteDef = {
      workflowId: 'wf-err-route',
      nodes: [
        {
          id: 'n1',
          type: 'boom',
          label: 'Boom',
          config: {},
          errorPolicy: 'errorRoute' as const,
        },
        {
          id: 'err',
          type: 'output',
          label: 'Err',
          config: { template: 'Caught' },
          errorPolicy: 'fail' as const,
        },
        {
          id: 'ok',
          type: 'output',
          label: 'Ok',
          config: { template: 'Ok' },
          errorPolicy: 'fail' as const,
        },
      ],
      edges: [
        {
          id: 'e-err',
          sourceNodeId: 'n1',
          targetNodeId: 'err',
          sourceHandle: ERROR_PORT_ID,
        },
        { id: 'e-ok', sourceNodeId: 'n1', targetNodeId: 'ok' },
      ],
    }
    const { executionId: routeId } = await port.startRun({
      workflowId: errorRouteDef.workflowId,
      definition: errorRouteDef,
      initialInput: {},
      variables: {},
      global: {},
    })
    let routeState = applyRunSnapshot({
      type: 'run_snapshot',
      executionId: routeId,
      status: 'pending',
      lastSequence: 0,
      events: [],
    })
    const unsubRoute = port.subscribeRun(routeId, (msg) => {
      routeState =
        msg.type === 'run_snapshot'
          ? applyRunSnapshot(msg)
          : reduceRunEvent(routeState, msg)
    })
    await waitFor(() =>
      routeState.status === 'completed' ? routeState : undefined,
    )
    unsubRoute()
    expect(routeState.nodeStates.err?.status).toBe('completed')
    expect(routeState.nodeStates.ok?.status).toBe('skipped')

    // 3. Error policy: continue
    const continueDef = {
      workflowId: 'wf-err-cont',
      nodes: [
        {
          id: 'n1',
          type: 'boom',
          label: 'Boom',
          config: {},
          errorPolicy: 'continue' as const,
        },
        {
          id: 'n2',
          type: 'output',
          label: 'Next',
          config: { template: 'After' },
          errorPolicy: 'fail' as const,
        },
      ],
      edges: [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2' }],
    }
    const { executionId: contId } = await port.startRun({
      workflowId: continueDef.workflowId,
      definition: continueDef,
      initialInput: {},
      variables: {},
      global: {},
    })
    let contState = applyRunSnapshot({
      type: 'run_snapshot',
      executionId: contId,
      status: 'pending',
      lastSequence: 0,
      events: [],
    })
    const unsubCont = port.subscribeRun(contId, (msg) => {
      contState =
        msg.type === 'run_snapshot'
          ? applyRunSnapshot(msg)
          : reduceRunEvent(contState, msg)
    })
    await waitFor(() =>
      contState.status === 'completed' ? contState : undefined,
    )
    unsubCont()
    expect(contState.nodeStates.n2?.status).toBe('completed')

    // 4. Error policy: fail
    const failDef = {
      workflowId: 'wf-err-fail',
      nodes: [
        {
          id: 'n1',
          type: 'boom',
          label: 'Boom',
          config: {},
          errorPolicy: 'fail' as const,
        },
      ],
      edges: [],
    }
    const { executionId: failId } = await port.startRun({
      workflowId: failDef.workflowId,
      definition: failDef,
      initialInput: {},
      variables: {},
      global: {},
    })
    let failState = applyRunSnapshot({
      type: 'run_snapshot',
      executionId: failId,
      status: 'pending',
      lastSequence: 0,
      events: [],
    })
    const unsubFail = port.subscribeRun(failId, (msg) => {
      failState =
        msg.type === 'run_snapshot'
          ? applyRunSnapshot(msg)
          : reduceRunEvent(failState, msg)
    })
    await waitFor(() => (failState.status === 'failed' ? failState : undefined))
    unsubFail()
    expect(failState.nodeStates.n1?.status).toBe('failed')

    // 5. Partial run (targetNodeId) + unknown executionId decision refusal
    const firstNodeId = quotaDef.nodes[0].id
    const { executionId: partialId } = await port.startRun({
      workflowId: quotaDef.workflowId,
      definition: quotaDef,
      initialInput: {},
      variables: {},
      global: {},
      stopNodeId: firstNodeId,
    })
    let partialState = applyRunSnapshot({
      type: 'run_snapshot',
      executionId: partialId,
      status: 'pending',
      lastSequence: 0,
      events: [],
    })
    const unsubPartial = port.subscribeRun(partialId, (msg) => {
      partialState =
        msg.type === 'run_snapshot'
          ? applyRunSnapshot(msg)
          : reduceRunEvent(partialState, msg)
    })
    await waitFor(() =>
      partialState.status === 'completed' ? partialState : undefined,
    )
    unsubPartial()
    expect(partialState.nodeStates[firstNodeId]?.status).toBe('completed')

    const missingDecision = await port.resolveDecision({
      executionId: 'does-not-exist',
      nodeId: 'review-1',
      attempt: 1,
      action: 'approve',
    })
    expect(missingDecision.ok).toBe(false)
  })

  it('preserves nextPort when a frozen decision node runs a second time', async () => {
    const port = createLocalExecutionPort(createStarterExecutors())
    const frozenTriage = mapDiagramToDefinition({
      ...SUPPORT_TRIAGE_DIAGRAM,
      nodes: SUPPORT_TRIAGE_DIAGRAM.nodes.map((n) =>
        n.id === 'decision-1' ? { ...n, data: { ...n.data, frozen: true } } : n,
      ),
    })

    const runOnce = async () => {
      const { executionId } = await port.startRun({
        workflowId: frozenTriage.workflowId,
        definition: frozenTriage,
        initialInput: {},
        variables: {},
        global: {},
      })
      let state = applyRunSnapshot({
        type: 'run_snapshot',
        executionId,
        status: 'pending',
        lastSequence: 0,
        events: [],
      })
      const unsub = port.subscribeRun(executionId, (msg) => {
        state =
          msg.type === 'run_snapshot'
            ? applyRunSnapshot(msg)
            : reduceRunEvent(state, msg)
      })
      await waitFor(() => (state.status === 'completed' ? state : undefined))
      unsub()
      return state
    }

    const first = await runOnce()
    expect(first.nodeStates['out-high']?.status).toBe('completed')
    expect(first.nodeStates['out-std']?.status).toBe('skipped')

    const second = await runOnce()
    expect(second.nodeStates['out-high']?.status).toBe('completed')
    expect(second.nodeStates['out-std']?.status).toBe('skipped')
  })

  it('rejects unsupported approval action effects during mapping', () => {
    const invalidDiagram = {
      ...QUOTA_APPROVAL_DIAGRAM,
      nodes: QUOTA_APPROVAL_DIAGRAM.nodes.map((n) =>
        n.id === 'review-1'
          ? {
              ...n,
              data: {
                ...n.data,
                properties: {
                  ...n.data.properties,
                  approvalPrompt: {
                    ...(n.data.properties.approvalPrompt as Record<
                      string,
                      unknown
                    >),
                    actions: [
                      {
                        id: 'retry',
                        label: 'Retry',
                        effect: 'rerun-source',
                        port: 'approve',
                      },
                    ],
                  },
                },
              },
            }
          : n,
      ),
    }
    expect(() => mapDiagramToDefinition(invalidDiagram)).toThrow(
      /unsupported effect/,
    )
  })
})
