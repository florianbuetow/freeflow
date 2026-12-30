import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Freeflow, FreeflowProvider } from '../freeflow/index'
import { WorkflowNodeRuntimeContext } from './nodeRuntimeContext'
import { PropertiesForm, RunOutputInspector } from './PropertiesForm'
import type { NodeTypeDefinition, WorkflowNode } from './types'
import { WorkflowCanvasNode, WorkflowStickyNote } from './WorkflowNode'

const richDef: NodeTypeDefinition = {
  type: 'rich',
  label: 'Rich Node',
  category: 'ai',
  description: 'Exercises all field kinds',
  accent: 'indigo',
  supportsToolMode: true,
  fields: [
    {
      key: 'title',
      label: 'Title',
      kind: 'text',
      required: true,
      allowPinToNode: true,
    },
    {
      key: 'prompt',
      label: 'Prompt',
      kind: 'textarea',
    },
    { key: 'count', label: 'Count', kind: 'number', min: 1, max: 10 },
    {
      key: 'temp',
      label: 'Temperature',
      kind: 'slider',
      min: 0,
      max: 1,
      step: 0.1,
    },
    { key: 'runAt', label: 'Run at', kind: 'time' },
    {
      key: 'headers',
      label: 'Headers',
      kind: 'keyValue',
    },
    {
      key: 'branches',
      label: 'Branches',
      kind: 'branches',
    },
    {
      key: 'approvalPrompt',
      label: 'Decision actions',
      kind: 'decisionActions',
    },
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      options: [
        { label: 'Fast', value: 'fast' },
        { label: 'Deep', value: 'deep' },
      ],
    },
    { key: 'enabled', label: 'Enabled', kind: 'boolean' },
    { key: 'payload', label: 'Payload', kind: 'prompt' },
    { key: 'rows', label: 'Rows', kind: 'table' },
    { key: 'dueDate', label: 'Due date', kind: 'date' },
    {
      key: 'secretNote',
      label: 'Secret note',
      kind: 'text',
      placement: 'advanced',
      visibleWhen: (props) => props.mode === 'deep',
    },
  ],
  resolveFields: async () => ({ title: 'Refreshed' }),
}

const baseNode: WorkflowNode = {
  id: 'n1',
  type: 'workflowNode',
  position: { x: 0, y: 0 },
  data: {
    nodeType: 'rich',
    label: 'My Step',
    properties: {
      title: 'Hello',
      prompt: 'Hi ',
      count: 3,
      temp: 0.5,
      runAt: '09:30',
      headers: [{ key: 'Accept', value: 'application/json' }],
      branches: [
        {
          id: 'b1',
          label: 'High',
          port: 'high',
          left: '{{input.amount}}',
          operator: 'gt',
          right: '50',
        },
        {
          id: 'b2',
          label: 'Low',
          port: 'low',
          left: '{{input.amount}}',
          operator: 'lt',
          right: '50',
        },
      ],
      approvalPrompt: {
        prompt: 'Approve?',
        actions: [
          {
            value: 'approve',
            label: 'Approve',
            port: 'approve',
            tone: 'primary',
          },
          {
            value: 'reject',
            label: 'Reject',
            port: 'reject',
            tone: 'danger',
            requiresRationale: true,
          },
        ],
        editableFields: [],
      },
      mode: 'deep',
      enabled: true,
      payload: '{"ok":true}',
      dueDate: '2026-12-13',
      secretNote: 'hidden',
    },
    pinnedFields: ['title'],
    exposedInputs: [],
    errorPolicy: 'fail',
  },
}

describe('PropertiesForm and RunOutputInspector', () => {
  it('renders and updates all field kinds, variable suggestions, advanced toggle, and node actions', async () => {
    const user = userEvent.setup()
    const onChangeProperties = vi.fn()
    const onChangeLabel = vi.fn()
    const onTogglePinField = vi.fn()
    const onToggleExposeInput = vi.fn()
    const onToggleFrozen = vi.fn()
    const onToggleToolMode = vi.fn()
    const onDeleteNode = vi.fn()

    render(
      <PropertiesForm
        node={baseNode}
        definition={richDef}
        suggestions={[
          {
            id: 'trigger.customer',
            expression: '{{input.customer}}',
            label: 'customer',
            group: 'Trigger',
            type: 'string',
          },
        ]}
        readOnly={false}
        onChangeProperties={onChangeProperties}
        onChangeLabel={onChangeLabel}
        onTogglePinField={onTogglePinField}
        onToggleExposeInput={onToggleExposeInput}
        onToggleFrozen={onToggleFrozen}
        onToggleToolMode={onToggleToolMode}
        onDeleteNode={onDeleteNode}
      />,
    )

    // Label, freeze, tool mode, delete
    fireEvent.change(screen.getByLabelText(/Step label/i), {
      target: { value: 'Renamed' },
    })
    expect(onChangeLabel).toHaveBeenCalledWith('Renamed')
    await user.click(screen.getByRole('button', { name: /Freeze/i }))
    expect(onToggleFrozen).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /^Tool$/i }))
    expect(onToggleToolMode).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Delete/i }))
    expect(onDeleteNode).toHaveBeenCalled()

    // Field edits: text, number, select, boolean, json, date, table
    fireEvent.change(screen.getByLabelText(/^Rows/i), {
      target: { value: '[{"a":1}]' },
    })
    expect(onChangeProperties).toHaveBeenCalledWith({ rows: [{ a: 1 }] })
    fireEvent.change(screen.getByLabelText(/^Rows/i), {
      target: { value: '{not-json' },
    })
    expect(onChangeProperties).toHaveBeenCalledWith({ rows: '{not-json' })
    fireEvent.change(screen.getByLabelText(/^Title/i), {
      target: { value: 'Updated' },
    })
    fireEvent.change(screen.getByLabelText(/^Count/i), {
      target: { value: '5' },
    })
    await user.selectOptions(screen.getByLabelText(/^Mode/i), 'fast')
    await user.click(screen.getByLabelText(/^Enabled/i))
    fireEvent.change(screen.getByLabelText(/^Payload/i), {
      target: { value: '{"a":2}' },
    })
    fireEvent.change(screen.getByLabelText(/^Due date/i), {
      target: { value: '2026-12-20' },
    })
    fireEvent.change(screen.getByLabelText(/^Temperature/i), {
      target: { value: '0.8' },
    })
    fireEvent.change(screen.getByLabelText(/^Run at/i), {
      target: { value: '10:00' },
    })
    fireEvent.change(screen.getByLabelText('Headers key 1'), {
      target: { value: 'X-Test' },
    })
    fireEvent.change(screen.getByLabelText('Headers value 1'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('Branch 1 label'), {
      target: { value: 'Urgent' },
    })
    await user.click(screen.getByRole('button', { name: 'Remove branch High' }))
    await user.click(screen.getByRole('button', { name: '+ Add branch' }))
    await user.click(screen.getByRole('button', { name: 'Pinned' }))
    expect(onTogglePinField).toHaveBeenCalledWith('title')
    await user.click(screen.getAllByRole('button', { name: 'API' })[0])
    expect(onToggleExposeInput).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '+ customer' }))
    expect(onChangeProperties).toHaveBeenCalled()

    // Variable picker
    fireEvent.change(screen.getByLabelText(/^Prompt/i), {
      target: { value: 'Hi {{' },
    })

    // Advanced section toggle + refresh
    await user.click(screen.getByRole('button', { name: /Show advanced/i }))
    expect(screen.getByLabelText(/Secret note/i)).toBeInTheDocument()
    const refreshBtn = screen.queryByRole('button', { name: /^Refresh$/i })
    if (refreshBtn) {
      await user.click(refreshBtn)
    }
  })

  it('switches RunOutputInspector tabs across completed, failed, and skipped node states', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <RunOutputInspector
        nodeId="n1"
        state={{
          status: 'completed',
          attempt: 1,
          output: { total: 42, rows: [{ name: 'A', score: 10 }] },
          durationMs: 18,
          tokenUsage: { inputTokens: 12, outputTokens: 20 },
        }}
        events={[]}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'JSON' }))
    await user.click(screen.getByRole('button', { name: 'Table' }))
    await user.click(screen.getByRole('button', { name: 'Inputs' }))
    await user.click(screen.getByRole('button', { name: 'Summary' }))

    rerender(
      <RunOutputInspector
        nodeId="n1"
        state={{
          status: 'failed',
          attempt: 1,
          error: { message: 'Request failed' },
        }}
        events={[]}
      />,
    )
    expect(screen.getByText(/Request failed/)).toBeInTheDocument()

    rerender(
      <RunOutputInspector
        nodeId="n1"
        state={{
          status: 'skipped',
          attempt: 0,
          skippedBy: 'decision-1',
        }}
        events={[]}
      />,
    )
    expect(screen.getByText('Skipped')).toBeInTheDocument()
  })

  it('renders WorkflowCanvasNode across run states, visualize output, multi-output, plugins, and sticky notes', async () => {
    const user = userEvent.setup()
    const onRunUpToNode = vi.fn()
    const onSelectDecide = vi.fn()
    const onSelectOutput = vi.fn()
    const onUpdateNote = vi.fn()
    const onToggleCollapse = vi.fn()
    const onPortFilter = vi.fn()

    const vizDef: NodeTypeDefinition = {
      type: 'visualize',
      label: 'Visualize',
      category: 'output',
      description: 'Render summary',
      accent: 'emerald',
      deprecatedMessage: 'Use v2',
      fields: [
        { key: 'title', label: 'Title', kind: 'text', allowPinToNode: true },
      ],
      mutuallyExclusiveOutputs: [
        { value: 'summary', label: 'Summary' },
        { value: 'json', label: 'JSON' },
      ],
    }

    const baseCtx = {
      nodeTypeMap: new Map([
        ['rich', richDef],
        ['visualize', vizDef],
      ]),
      layoutDirection: 'DOWN' as const,
      runNodeStates: {
        n1: {
          status: 'waiting' as const,
          attempt: 1,
          pausedAt: '2026-12-13T10:15:00.000Z',
        },
        n2: {
          status: 'completed' as const,
          attempt: 1,
          durationMs: 25,
          output: {
            headline: 'Metrics',
            displayMode: 'stats',
            data: { total: 42, passed: 40 },
          },
        },
        n3: {
          status: 'failed' as const,
          attempt: 2,
          error: { message: 'Boom' },
        },
      },
      isRunMode: false,
      activePortFilter: 'text' as const,
      plugins: [
        {
          id: 'p1',
          renderNodeOverlay: () => <span>OverlayTag</span>,
          renderNodeFooter: () => <span>FooterTag</span>,
        },
      ],
      onRunUpToNode,
      onSelectDecide,
      onSelectOutput,
      onUpdateNote,
      onToggleCollapse,
      onPortFilter,
    }

    const nodes = [
      {
        id: 'n1',
        type: 'workflowNode',
        position: { x: 0, y: 0 },
        selected: true,
        data: {
          ...baseNode.data,
          frozen: true,
          toolMode: true,
          properties: {
            ...baseNode.data.properties,
            branches: [{ id: 'b1', label: 'Yes', port: 'yes' }],
          },
        },
      },
      {
        id: 'n2',
        type: 'workflowNode',
        position: { x: 260, y: 0 },
        selected: false,
        data: {
          nodeType: 'visualize',
          label: 'Viz',
          properties: { title: 'Dashboard' },
          pinnedFields: ['title'],
          selectedOutput: 'summary',
        },
      },
      {
        id: 'n3',
        type: 'workflowNode',
        position: { x: 520, y: 0 },
        selected: false,
        data: {
          nodeType: 'rich',
          label: 'Failed Step',
          properties: {},
          collapsed: true,
        },
      },
      {
        id: 'note-1',
        type: 'stickyNote',
        position: { x: 0, y: 240 },
        data: {
          nodeType: 'sticky-note',
          label: 'Note',
          properties: { text: 'Remember this', color: '#fef08a' },
        },
      },
    ]

    render(
      <div style={{ width: 900, height: 600 }}>
        <FreeflowProvider>
          <WorkflowNodeRuntimeContext.Provider value={baseCtx}>
            <Freeflow
              nodes={nodes}
              edges={[]}
              nodeTypes={{
                workflowNode: WorkflowCanvasNode,
                stickyNote: WorkflowStickyNote,
              }}
            />
          </WorkflowNodeRuntimeContext.Provider>
        </FreeflowProvider>
      </div>,
    )

    expect(screen.getAllByText('OverlayTag').length).toBeGreaterThan(0)
    expect(screen.getAllByText('FooterTag').length).toBeGreaterThan(0)
    expect(screen.getByText(/Deprecated: Use v2/)).toBeInTheDocument()
    expect(screen.getByText('Metrics')).toBeInTheDocument()
    const branch = screen.getByRole('button', { name: 'My Step Yes output' })
    expect(branch).toHaveAttribute('data-port-type', 'tool')
    await user.click(branch)
    expect(onPortFilter).toHaveBeenCalledWith('tool')
    await user.click(screen.getByRole('button', { name: /Decide/i }))
    expect(onSelectDecide).toHaveBeenCalledWith('n1')
    const outputSelect = screen.getByLabelText(/Viz active output/i)
    await user.selectOptions(outputSelect, 'json')
    expect(onSelectOutput).toHaveBeenCalledWith('n2', 'json')
    await user.click(screen.getByRole('button', { name: 'Run up to My Step' }))
    expect(onRunUpToNode).toHaveBeenCalledWith('n1')
    await user.click(screen.getByRole('button', { name: 'Minimize My Step' }))
    expect(onToggleCollapse).toHaveBeenCalledWith('n1')
  })
})
