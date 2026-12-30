import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFlowStudioStore } from './store'
import {
  QUOTA_APPROVAL_DIAGRAM,
  STARTER_NODE_TYPES,
  SUPPORT_TRIAGE_DIAGRAM,
  createStarterExecutors,
} from './presets'
import FlowStudioPage from './FlowStudioPage'

describe('FlowStudio store, starter executors, and full page', () => {
  it('supports node lifecycle, editing, clipboard, history, drafts, chat sessions, and serialization', () => {
    const store = createFlowStudioStore(QUOTA_APPROVAL_DIAGRAM)
    const initialCount = store.getState().nodes.length
    const transformDef = STARTER_NODE_TYPES.find((d) => d.type === 'transform')!
    const added = store
      .getState()
      .addNodeFromDefinition(transformDef, { x: 100, y: 120 })
    expect(store.getState().nodes).toHaveLength(initialCount + 1)

    store.getState().selectNode(added.id)
    store
      .getState()
      .updateNodeProperties(added.id, { url: 'https://example.com' })
    store
      .getState()
      .updateNodeMeta(added.id, { label: 'Fetch API', collapsed: true })
    store.getState().togglePinField(added.id, 'url')
    store.getState().togglePinField(added.id, 'url')
    store.getState().toggleExposeInput(added.id, 'url')
    store.getState().toggleExposeInput(added.id, 'url')
    store.getState().toggleMinimizeAll()
    store.getState().toggleMinimizeAll()

    // Copy & paste
    store.getState().copySelected()
    store.getState().pasteClipboard()
    expect(store.getState().nodes).toHaveLength(initialCount + 2)

    // Undo & redo
    store.getState().undo()
    expect(store.getState().nodes).toHaveLength(initialCount + 1)
    store.getState().redo()
    expect(store.getState().nodes).toHaveLength(initialCount + 2)

    // Delete selected
    store.getState().deleteSelected()
    expect(store.getState().nodes).toHaveLength(initialCount + 1)

    // Sticky note, direction, theme, toggles, drafts, chat sessions
    store.getState().addStickyNote({ x: 50, y: 50 })
    store.getState().setLayoutDirection('DOWN')
    store.getState().setTheme('dark')
    store.getState().toggleLibrary()
    store.getState().toggleProperties()
    store.getState().toggleLog()
    store.getState().togglePlayground()
    store.getState().setPaletteQuery('ai')
    store.getState().setActivePortFilter('text')
    store.getState().setWorkflowName('Custom Flow')
    store.getState().storeApprovalDraft('review', {
      values: { note: 'ok' },
      reason: 'verified',
    })
    store.getState().clearApprovalDraft('review')

    store.getState().createChatSession()
    const sessionId = store.getState().activeChatSessionId
    store.getState().selectChatSession(sessionId)
    store.getState().appendChatMessage(sessionId, {
      id: 'm1',
      role: 'user',
      text: 'Hello',
      timestamp: new Date().toISOString(),
    })

    // Select node output rewriting
    const aiDef = STARTER_NODE_TYPES.find((d) => d.type === 'ai-agent')!
    const aiNode = store
      .getState()
      .addNodeFromDefinition(aiDef, { x: 200, y: 200 })
    store.getState().selectNodeOutput(aiNode.id, 'json')

    // Load diagram & serialize
    const exported = store.getState().toDiagram()
    expect(exported.name).toBe('Custom Flow')
    store.getState().loadDiagram(SUPPORT_TRIAGE_DIAGRAM)
    expect(store.getState().workflowName).toBe(SUPPORT_TRIAGE_DIAGRAM.name)

    // Collapse selection into subflow and expand it back
    store
      .getState()
      .setNodes((nodes) => nodes.map((n, i) => ({ ...n, selected: i < 2 })))
    const countBeforeCollapse = store.getState().nodes.length
    store.getState().collapseSelectionToSubflow('Grouped Steps')
    expect(store.getState().nodes.length).toBeLessThan(countBeforeCollapse)
    store.getState().expandSelectedSubflow()
    expect(store.getState().nodes.length).toBe(countBeforeCollapse)

    store.getState().resetRun()
  })

  it('executes all starter node executors across branches and formats', async () => {
    const executors = createStarterExecutors()
    const ctx = {
      workflowId: 'wf-1',
      executionId: 'exec-1',
      initialInput: { team: 'Inference', requestedGpus: 16 },
      global: { ENV: 'test' },
      variables: {},
      nodeOutputs: {
        trigger: {
          team: 'Inference',
          requestedGpus: 16,
          region: 'eu-central-1',
        },
      },
      signal: new AbortController().signal,
    }

    const expectOutput = (
      res: Awaited<ReturnType<typeof executors.trigger>>,
    ) => {
      expect('output' in res).toBe(true)
      return 'output' in res ? res.output : undefined
    }

    const trig = await executors.trigger(
      {
        id: 't1',
        type: 'trigger',
        label: 'T',
        config: { samplePayload: '{"x":1}' },
        errorPolicy: 'fail',
      },
      ctx,
    )
    expect(expectOutput(trig)).toMatchObject({ x: 1, team: 'Inference' })

    expect(() =>
      executors.trigger(
        {
          id: 't2',
          type: 'trigger',
          label: 'T',
          config: { samplePayload: '{invalid' },
          errorPolicy: 'fail',
        },
        ctx,
      ),
    ).toThrow()

    const trigEmpty = await executors.trigger(
      {
        id: 't3',
        type: 'trigger',
        label: 'T',
        config: {},
        errorPolicy: 'fail',
      },
      ctx,
    )
    expect(expectOutput(trigEmpty)).toEqual(ctx.initialInput)

    const aiRes = await executors['ai-agent'](
      {
        id: 'a1',
        type: 'ai-agent',
        label: 'AI',
        config: { prompt: 'Summarize {{input.team}}' },
        errorPolicy: 'fail',
      },
      ctx,
    )
    expect(expectOutput(aiRes)).toBeDefined()

    const decRes = await executors.decision(
      {
        id: 'd1',
        type: 'decision',
        label: 'D',
        config: {
          branches: [
            {
              id: 'b1',
              label: 'High',
              port: 'high',
              left: '{{input.requestedGpus}}',
              operator: 'gt',
              right: '100',
            },
            {
              id: 'b2',
              label: 'Low',
              port: 'low',
              left: '{{input.requestedGpus}}',
              operator: 'lt',
              right: '100',
            },
          ],
        },
        errorPolicy: 'fail',
      },
      ctx,
    )
    expect('nextPort' in decRes ? decRes.nextPort : undefined).toBe('low')

    const decEq = await executors.decision(
      {
        id: 'd2',
        type: 'decision',
        label: 'D',
        config: {
          branches: [
            {
              id: 'b0',
              label: 'Eq',
              port: 'eq',
              left: 'nope',
              operator: 'equals',
              right: 'yes',
            },
            {
              id: 'b0b',
              label: 'Neq',
              port: 'neq',
              left: 'same',
              operator: 'not_equals',
              right: 'same',
            },
            {
              id: 'b1',
              label: 'Contains',
              port: 'ok',
              left: 'hello world',
              operator: 'contains',
              right: 'world',
            },
          ],
        },
        errorPolicy: 'fail',
      },
      ctx,
    )
    expect('nextPort' in decEq ? decEq.nextPort : undefined).toBe('ok')

    expect(() =>
      executors.decision(
        {
          id: 'd2b',
          type: 'decision',
          label: 'D',
          config: {
            branches: [
              {
                id: 'b1',
                label: 'NoMatch',
                port: 'p1',
                left: 'a',
                operator: 'equals',
                right: 'b',
              },
            ],
          },
          errorPolicy: 'fail',
        },
        ctx,
      ),
    ).toThrow(/No decision branch matched/)

    expect(() =>
      executors.decision(
        {
          id: 'd3',
          type: 'decision',
          label: 'D',
          config: {},
          errorPolicy: 'fail',
        },
        ctx,
      ),
    ).toThrow()

    expect(() =>
      executors['human-review'](
        {
          id: 'hr1',
          type: 'human-review',
          label: 'HR',
          config: {},
          errorPolicy: 'fail',
        },
        ctx,
      ),
    ).toThrow()

    const transformRes = await executors.transform(
      {
        id: 'tr1',
        type: 'transform',
        label: 'Tr',
        config: { method: 'POST', url: 'https://api.test', body: 'ok' },
        errorPolicy: 'fail',
      },
      ctx,
    )
    expect(expectOutput(transformRes)).toMatchObject({
      status: 200,
      summary: 'ok',
    })

    const loopRes = await executors.loop(
      {
        id: 'l1',
        type: 'loop',
        label: 'L',
        config: { items: '["a","b"]', maxIterations: 5 },
        errorPolicy: 'fail',
      },
      ctx,
    )
    expect(expectOutput(loopRes)).toMatchObject({ itemsProcessed: 2 })

    expect(() =>
      executors.loop(
        {
          id: 'l2',
          type: 'loop',
          label: 'L',
          config: { items: '{"not":"array"}' },
          errorPolicy: 'fail',
        },
        ctx,
      ),
    ).toThrow()

    const visRes = await executors.visualize(
      {
        id: 'v1',
        type: 'visualize',
        label: 'V',
        config: { displayMode: 'table', headline: 'Summary' },
        errorPolicy: 'fail',
      },
      ctx,
    )
    expect(expectOutput(visRes)).toMatchObject({
      visualized: true,
      displayMode: 'table',
    })

    const outRes = await executors.output(
      {
        id: 'o1',
        type: 'output',
        label: 'O',
        config: { template: 'Done {{input.team}}' },
        errorPolicy: 'fail',
      },
      ctx,
    )
    expect(expectOutput(outRes)).toEqual({ message: 'Done Inference' })
  })

  it('renders the full-page FlowStudioPage with back link and builder shell', () => {
    render(<FlowStudioPage />)
    expect(
      screen.getByRole('link', { name: /Back to Freeflow/i }),
    ).toHaveAttribute('href', '/')
    expect(
      screen.getByRole('heading', { name: 'Flow Studio' }),
    ).toBeInTheDocument()
  })
})
