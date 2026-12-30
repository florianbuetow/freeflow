import type { StepRunnerMap } from './execution'
import type {
  DecisionBranch,
  ApprovalPrompt,
  NodeTypeDefinition,
  WorkflowDiagram,
  WorkflowTemplate,
} from './types'
import { resolveTemplate } from './variables'

export const STARTER_NODE_TYPES: readonly NodeTypeDefinition[] = [
  {
    type: 'trigger',
    label: 'Trigger',
    category: 'Entry',
    description: 'Starts the workflow with an incoming payload.',
    accent: 'emerald',
    isStartNode: true,
    outputPortType: 'json',
    fields: [
      {
        key: 'eventName',
        label: 'Event name',
        kind: 'text',
        required: true,
        defaultValue: 'quota.requested',
        placement: 'inline',
        allowPinToNode: true,
      },
      {
        key: 'samplePayload',
        label: 'Sample payload',
        kind: 'textarea',
        required: true,
        defaultValue:
          '{"team":"Inference Platform","requestId":"REQ-7104","region":"eu-central-1","requestedGpus":16,"purpose":"Batch evaluation run"}',
        placement: 'panel',
        exposeAsInput: true,
      },
      {
        key: 'scheduledDate',
        label: 'Effective date',
        kind: 'date',
        defaultValue: '2026-12-13',
        placement: 'advanced',
      },
    ],
    outputSchema: [
      { key: 'team', label: 'Team', type: 'string' },
      { key: 'requestId', label: 'Request ID', type: 'string' },
      { key: 'region', label: 'Region', type: 'string' },
      { key: 'requestedGpus', label: 'Requested GPUs', type: 'number' },
      { key: 'purpose', label: 'Purpose', type: 'string' },
    ],
  },
  {
    type: 'ai-agent',
    label: 'AI Agent',
    category: 'AI',
    description: 'Generates text or structured JSON using variables and tools.',
    accent: 'violet',
    inputPortType: 'any',
    outputPortType: 'json',
    supportsToolMode: true,
    mutuallyExclusiveOutputs: [
      { label: 'Structured JSON', value: 'json' },
      { label: 'Text Response', value: 'response' },
      { label: 'Summary', value: 'summary' },
    ],
    fields: [
      {
        key: 'provider',
        label: 'Provider',
        kind: 'select',
        required: true,
        defaultValue: 'openai',
        placement: 'panel',
        allowPinToNode: true,
        options: [
          { label: 'OpenAI', value: 'openai' },
          { label: 'Anthropic', value: 'anthropic' },
          { label: 'Local / Custom', value: 'custom' },
        ],
      },
      {
        key: 'model',
        label: 'Model',
        kind: 'select',
        required: true,
        defaultValue: 'gpt-4.1-mini',
        placement: 'inline',
        allowPinToNode: true,
        options: (values) => {
          if (values.provider === 'anthropic') {
            return [
              { label: 'Claude Sonnet', value: 'claude-sonnet' },
              { label: 'Claude Haiku', value: 'claude-haiku' },
            ]
          }
          if (values.provider === 'custom') {
            return [
              { label: 'Local OpenAI-Compatible', value: 'local-default' },
            ]
          }
          return [
            { label: 'GPT-4.1 mini', value: 'gpt-4.1-mini' },
            { label: 'GPT-4.1', value: 'gpt-4.1' },
          ]
        },
      },
      {
        key: 'apiKey',
        label: 'API Key / Secret',
        kind: 'secret',
        defaultValue: '{{env.AI_API_KEY}}',
        placement: 'advanced',
      },
      {
        key: 'prompt',
        label: 'Prompt template',
        kind: 'prompt',
        required: true,
        defaultValue:
          'Draft a quota recommendation for {{step.trigger-1.team}} (Request {{step.trigger-1.requestId}}, {{step.trigger-1.requestedGpus}} GPUs).',
        placement: 'panel',
        exposeAsInput: true,
      },
      {
        key: 'responseFormat',
        label: 'Response format',
        kind: 'select',
        defaultValue: 'structured',
        placement: 'panel',
        options: [
          { label: 'Plain text', value: 'text' },
          { label: 'Structured JSON', value: 'structured' },
        ],
      },
      {
        key: 'outputSchema',
        label: 'Structured output fields',
        kind: 'outputSchema',
        defaultValue: [
          { key: 'requestedGpus', label: 'Requested GPUs', type: 'number' },
          { key: 'approvalNote', label: 'Reviewer Note', type: 'string' },
          { key: 'orderDate', label: 'Order Date', type: 'date' },
        ],
        visibleWhen: (values) => values.responseFormat === 'structured',
        placement: 'panel',
      },
      {
        key: 'temperature',
        label: 'Temperature',
        kind: 'slider',
        min: 0,
        max: 1,
        step: 0.1,
        defaultValue: 0.2,
        placement: 'advanced',
      },
    ],
    outputSchema: [{ key: 'response', label: 'Response', type: 'string' }],
  },
  {
    type: 'decision',
    label: 'Decision Router',
    category: 'Logic',
    description:
      'Evaluates ordered rules and routes execution down one branch.',
    accent: 'amber',
    inputPortType: 'any',
    outputPortType: 'any',
    fields: [
      {
        key: 'branches',
        label: 'Routing branches',
        kind: 'branches',
        defaultValue: [
          {
            id: 'b-high',
            label: 'High value (>= 40)',
            port: 'high',
            left: '{{step.trigger-1.refundAmount}}',
            operator: 'gt',
            right: '39',
          },
          {
            id: 'b-standard',
            label: 'Standard (< 40)',
            port: 'standard',
            left: '{{step.trigger-1.refundAmount}}',
            operator: 'lt',
            right: '40',
          },
        ] satisfies DecisionBranch[],
        placement: 'panel',
      },
    ],
    outputSchema: [
      { key: 'selectedRoute', label: 'Matched Branch', type: 'string' },
    ],
  },
  {
    type: 'human-review',
    label: 'Human Review',
    category: 'Human-in-the-loop',
    description:
      'Pauses the run until a reviewer approves, edits, or declines.',
    accent: 'rose',
    inputPortType: 'json',
    outputPortType: 'json',
    fields: [
      {
        key: 'approvalPrompt',
        label: 'Review configuration',
        kind: 'decisionActions',
        defaultValue: {
          version: 1,
          title: 'Approve quota increase',
          instructions:
            'Verify the target region and adjust the GPU allocation or reviewer note before approving.',
          fields: [
            {
              key: 'region',
              label: 'Region',
              type: 'string',
              readOnly: true,
            },
            {
              key: 'requestedGpus',
              label: 'Requested GPUs',
              type: 'number',
              required: true,
            },
            {
              key: 'approvalNote',
              label: 'Reviewer note',
              type: 'string',
              required: true,
            },
          ],
          actions: [
            {
              id: 'approve',
              label: 'Approve quota',
              effect: 'resume',
              port: 'approved',
            },
            {
              id: 'reject',
              label: 'Decline quota',
              effect: 'reject',
              port: 'rejected',
              requiresRationale: true,
            },
          ],
        } satisfies ApprovalPrompt,
        placement: 'panel',
      },
    ],
    outputSchema: [
      { key: 'action', label: 'Action', type: 'string' },
      { key: 'effect', label: 'Effect', type: 'string' },
      { key: 'edits', label: 'Edits', type: 'json' },
      { key: 'reason', label: 'Reason', type: 'string' },
    ],
  },
  {
    type: 'transform',
    label: 'HTTP / Transform',
    category: 'Actions',
    description: 'Formats a payload or calls an external webhook with headers.',
    accent: 'cyan',
    inputPortType: 'any',
    outputPortType: 'json',
    fields: [
      {
        key: 'method',
        label: 'HTTP Method',
        kind: 'select',
        defaultValue: 'POST',
        placement: 'inline',
        allowPinToNode: true,
        options: ['GET', 'POST', 'PUT'].map((method) => ({
          label: method,
          value: method,
        })),
      },
      {
        key: 'url',
        label: 'Endpoint URL',
        kind: 'text',
        required: true,
        defaultValue: 'https://api.example.com/refunds/confirm',
        placement: 'panel',
      },
      {
        key: 'headers',
        label: 'Headers',
        kind: 'keyValue',
        defaultValue: [{ key: 'Content-Type', value: 'application/json' }],
        placement: 'advanced',
      },
      {
        key: 'body',
        label: 'Payload template',
        kind: 'prompt',
        defaultValue:
          'Confirmed {{step.review-1.action}} for {{step.trigger-1.orderId}}.',
        visibleWhen: (values) => values.method !== 'GET',
        placement: 'panel',
      },
    ],
    outputSchema: [
      { key: 'status', label: 'Status', type: 'number' },
      { key: 'summary', label: 'Summary', type: 'string' },
    ],
  },
  {
    type: 'loop',
    label: 'Loop',
    category: 'Logic',
    description:
      'Iterates over an array of items and emits aggregated results.',
    accent: 'amber',
    inputPortType: 'json',
    outputPortType: 'json',
    fields: [
      {
        key: 'items',
        label: 'Items JSON array',
        kind: 'text',
        required: true,
        defaultValue: '["alpha","beta","gamma"]',
        placement: 'inline',
        allowPinToNode: true,
      },
      {
        key: 'maxIterations',
        label: 'Max iterations',
        kind: 'number',
        defaultValue: 10,
        placement: 'advanced',
      },
    ],
    outputSchema: [
      { key: 'itemsProcessed', label: 'Items Processed', type: 'number' },
      { key: 'results', label: 'Results', type: 'json' },
    ],
  },
  {
    type: 'visualize',
    label: 'Visualize',
    category: 'Output',
    description:
      'Renders live tables, stat cards, or formatted output inline on the node.',
    accent: 'cyan',
    inputPortType: 'any',
    outputPortType: 'json',
    fields: [
      {
        key: 'displayMode',
        label: 'Display mode',
        kind: 'select',
        defaultValue: 'stat-card',
        placement: 'inline',
        allowPinToNode: true,
        options: [
          { label: 'Stat card', value: 'stat-card' },
          { label: 'Key-value table', value: 'table' },
          { label: 'JSON preview', value: 'json' },
        ],
      },
      {
        key: 'headline',
        label: 'Card headline',
        kind: 'prompt',
        defaultValue: "Refund ${{step.agent-1.refundAmount ?? ''}}",
        placement: 'panel',
      },
    ],
    outputSchema: [{ key: 'visualized', label: 'Visualized', type: 'boolean' }],
  },
  {
    type: 'output',
    label: 'Output',
    category: 'Output',
    description: 'Captures and displays the final workflow result.',
    accent: 'indigo',
    inputPortType: 'any',
    fields: [
      {
        key: 'template',
        label: 'Final message',
        kind: 'prompt',
        defaultValue: "Completed for {{step.trigger-1.customer ?? ''}}.",
        placement: 'inline',
        allowPinToNode: true,
      },
    ],
    outputSchema: [{ key: 'message', label: 'Message', type: 'string' }],
  },
]

export const QUOTA_APPROVAL_DIAGRAM: WorkflowDiagram = {
  id: 'quota-approval',
  name: 'Quota Approval (HITL)',
  layoutDirection: 'RIGHT',
  envVars: {
    AI_API_KEY: 'demo-key',
    OPS_EMAIL: 'capacity@freeflow.dev',
  },
  nodes: [
    {
      id: 'trigger-1',
      type: 'workflowNode',
      position: { x: 40, y: 120 },
      data: {
        nodeType: 'trigger',
        label: 'Quota Request',
        isStartNode: true,
        pinnedFields: ['eventName'],
        properties: {
          eventName: 'quota.requested',
          samplePayload:
            '{"team":"Inference Platform","requestId":"REQ-7104","region":"eu-central-1","requestedGpus":16,"purpose":"Batch evaluation run"}',
          scheduledDate: '2026-12-13',
        },
      },
    },
    {
      id: 'agent-1',
      type: 'workflowNode',
      position: { x: 350, y: 120 },
      data: {
        nodeType: 'ai-agent',
        label: 'Draft Quota Summary',
        pinnedFields: ['model'],
        properties: {
          provider: 'openai',
          model: 'gpt-4.1-mini',
          apiKey: '{{env.AI_API_KEY}}',
          prompt:
            'Summarize the quota request for {{step.trigger-1.team}} ({{step.trigger-1.requestId}}).',
          responseFormat: 'structured',
          outputSchema: [
            { key: 'requestedGpus', label: 'Requested GPUs', type: 'number' },
            { key: 'approvalNote', label: 'Reviewer Note', type: 'string' },
            { key: 'region', label: 'Region', type: 'string' },
          ],
          temperature: 0.2,
        },
      },
    },
    {
      id: 'review-1',
      type: 'workflowNode',
      position: { x: 670, y: 90 },
      data: {
        nodeType: 'human-review',
        label: 'Capacity Sign-Off',
        properties: {
          approvalPrompt: {
            version: 1,
            title: 'Approve quota increase',
            instructions:
              'Adjust the GPU count or reviewer note before approving, or decline with a reason.',
            draftSourceStepId: 'agent-1',
            fields: [
              {
                key: 'region',
                label: 'Region',
                type: 'string',
                readOnly: true,
              },
              {
                key: 'requestedGpus',
                label: 'Requested GPUs',
                type: 'number',
                required: true,
              },
              {
                key: 'approvalNote',
                label: 'Reviewer note',
                type: 'string',
                required: true,
              },
            ],
            actions: [
              {
                id: 'approve',
                label: 'Approve quota',
                effect: 'resume',
                port: 'approved',
              },
              {
                id: 'reject',
                label: 'Decline quota',
                effect: 'reject',
                port: 'rejected',
                requiresRationale: true,
              },
            ],
          } satisfies ApprovalPrompt,
        },
      },
    },
    {
      id: 'confirm-1',
      type: 'workflowNode',
      position: { x: 1000, y: 40 },
      data: {
        nodeType: 'output',
        label: 'Provision Quota',
        pinnedFields: ['template'],
        properties: {
          template:
            'Quota {{step.review-1.effect}} for {{step.trigger-1.team}} ({{step.trigger-1.requestId}}).',
        },
      },
    },
    {
      id: 'rejected-1',
      type: 'workflowNode',
      position: { x: 1000, y: 230 },
      data: {
        nodeType: 'output',
        label: 'Log Decline',
        pinnedFields: ['template'],
        properties: {
          template:
            "Quota declined for {{step.trigger-1.requestId}}: {{step.review-1.reason ?? ''}}",
        },
      },
    },
  ],
  edges: [
    { id: 'e-1', source: 'trigger-1', target: 'agent-1' },
    { id: 'e-2', source: 'agent-1', target: 'review-1' },
    {
      id: 'e-3',
      source: 'review-1',
      sourceHandle: 'approved',
      target: 'confirm-1',
    },
    {
      id: 'e-4',
      source: 'review-1',
      sourceHandle: 'rejected',
      target: 'rejected-1',
    },
  ],
}

export const SUPPORT_TRIAGE_DIAGRAM: WorkflowDiagram = {
  id: 'support-triage',
  name: 'Support Triage Router',
  layoutDirection: 'RIGHT',
  envVars: {
    AI_API_KEY: 'demo-key',
  },
  nodes: [
    {
      id: 'trigger-1',
      type: 'workflowNode',
      position: { x: 40, y: 120 },
      data: {
        nodeType: 'trigger',
        label: 'Incoming Ticket',
        isStartNode: true,
        pinnedFields: ['eventName'],
        properties: {
          eventName: 'ticket.created',
          samplePayload:
            '{"team":"Search Indexing","requestId":"REQ-9001","region":"us-west-2","requestedGpus":64,"purpose":"Re-index cluster"}',
        },
      },
    },
    {
      id: 'decision-1',
      type: 'workflowNode',
      position: { x: 360, y: 110 },
      data: {
        nodeType: 'decision',
        label: 'Route by Capacity',
        properties: {
          branches: [
            {
              id: 'b-high',
              label: 'High capacity (> 32)',
              port: 'high',
              left: '{{step.trigger-1.requestedGpus}}',
              operator: 'gt',
              right: '32',
            },
            {
              id: 'b-standard',
              label: 'Standard (<= 32)',
              port: 'standard',
              left: '{{step.trigger-1.requestedGpus}}',
              operator: 'lt',
              right: '33',
            },
          ] satisfies DecisionBranch[],
        },
      },
    },
    {
      id: 'out-high',
      type: 'workflowNode',
      position: { x: 700, y: 40 },
      data: {
        nodeType: 'output',
        label: 'Escalate to Specialist',
        pinnedFields: ['template'],
        properties: {
          template:
            'Escalated {{step.trigger-1.requestId}} ({{step.trigger-1.requestedGpus}} GPUs) for {{step.trigger-1.team}}.',
        },
      },
    },
    {
      id: 'out-std',
      type: 'workflowNode',
      position: { x: 700, y: 220 },
      data: {
        nodeType: 'output',
        label: 'Auto-Resolve',
        pinnedFields: ['template'],
        properties: {
          template: 'Auto-resolved {{step.trigger-1.requestId}}.',
        },
      },
    },
  ],
  edges: [
    { id: 'st-1', source: 'trigger-1', target: 'decision-1' },
    {
      id: 'st-2',
      source: 'decision-1',
      sourceHandle: 'high',
      target: 'out-high',
    },
    {
      id: 'st-3',
      source: 'decision-1',
      sourceHandle: 'standard',
      target: 'out-std',
    },
  ],
}

export const STARTER_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    id: 'quota-approval',
    name: 'Quota Approval (HITL)',
    description:
      'AI drafts a capacity summary, execution pauses for reviewer sign-off and edits, and resumes down the chosen branch.',
    diagram: QUOTA_APPROVAL_DIAGRAM,
  },
  {
    id: 'support-triage',
    name: 'Support Triage Router',
    description:
      'Evaluates capacity rules and routes to specialist escalation or auto-resolution while marking untaken branches skipped.',
    diagram: SUPPORT_TRIAGE_DIAGRAM,
  },
]

function evaluateBranch(branch: DecisionBranch, leftValue: string): boolean {
  const right = branch.right
  switch (branch.operator) {
    case 'equals':
      return leftValue === right
    case 'not_equals':
      return leftValue !== right
    case 'contains':
      return leftValue.toLowerCase().includes(right.toLowerCase())
    case 'gt':
      return Number(leftValue) > Number(right)
    case 'lt':
      return Number(leftValue) < Number(right)
  }
}

export function createStarterExecutors(): StepRunnerMap {
  return {
    trigger(node, context) {
      const raw = node.config.samplePayload
      if (typeof raw === 'string' && raw.trim()) {
        try {
          const parsed = JSON.parse(raw) as Record<string, unknown>
          return { output: { ...parsed, ...context.initialInput } }
        } catch {
          throw new Error('Trigger samplePayload must be valid JSON')
        }
      }
      return { output: context.initialInput }
    },

    'ai-agent'(node, context) {
      const prompt = resolveTemplate(String(node.config.prompt ?? ''), {
        env: context.global,
        input: context.initialInput,
        step: context.nodeOutputs,
        vars: context.variables,
      })
      const firstUpstream = Object.values(context.nodeOutputs)[0] as
        Record<string, unknown> | undefined
      const requestedGpus =
        typeof firstUpstream?.requestedGpus === 'number'
          ? firstUpstream.requestedGpus
          : 16
      const region =
        typeof firstUpstream?.region === 'string'
          ? firstUpstream.region
          : 'eu-central-1'
      const team =
        typeof firstUpstream?.team === 'string' ? firstUpstream.team : 'Team'

      return {
        output: {
          response: `Prepared quota recommendation for ${team}: ${requestedGpus} GPUs in ${region}.`,
          requestedGpus,
          region,
          approvalNote: `Approved ${requestedGpus} GPUs for ${region}.`,
          promptUsed: prompt,
        },
        tokenUsage: {
          inputTokens: Math.max(24, Math.ceil(prompt.length / 4)),
          outputTokens: 42,
        },
      }
    },

    decision(node, context) {
      const branches =
        (node.config.branches as DecisionBranch[] | undefined) ?? []
      if (!branches.length) {
        throw new Error('Decision node has no branches configured')
      }
      for (const branch of branches) {
        const resolvedLeft = resolveTemplate(branch.left, {
          env: context.global,
          input: context.initialInput,
          step: context.nodeOutputs,
          vars: context.variables,
        })
        if (evaluateBranch(branch, resolvedLeft)) {
          return {
            output: { selectedRoute: branch.label, port: branch.port },
            nextPort: branch.port,
          }
        }
      }
      throw new Error('No decision branch matched')
    },

    'human-review'(node) {
      if (!node.approvalPrompt) {
        throw new Error(
          'Human Review node is missing approvalPrompt configuration',
        )
      }
      return { waiting: true }
    },

    transform(node, context) {
      const body = resolveTemplate(String(node.config.body ?? ''), {
        env: context.global,
        input: context.initialInput,
        step: context.nodeOutputs,
        vars: context.variables,
      })
      return {
        output: {
          status: 200,
          method: node.config.method ?? 'POST',
          url: node.config.url ?? '',
          summary: body || 'OK',
        },
      }
    },

    loop(node) {
      const raw = String(node.config.items ?? '[]')
      const max = Math.max(1, Number(node.config.maxIterations ?? 10))
      const parsed = JSON.parse(raw) as unknown
      if (!Array.isArray(parsed)) {
        throw new Error('Loop items must be a JSON array')
      }
      const bounded = parsed.slice(0, max)
      const results = bounded.map((item, index) => ({
        index,
        item,
        processed: true,
      }))
      return {
        output: {
          itemsProcessed: results.length,
          results,
        },
      }
    },

    visualize(node, context) {
      const headline = resolveTemplate(String(node.config.headline ?? ''), {
        env: context.global,
        input: context.initialInput,
        step: context.nodeOutputs,
        vars: context.variables,
      })
      const latestUpstream = Object.values(context.nodeOutputs).at(-1)
      return {
        output: {
          visualized: true,
          displayMode: node.config.displayMode ?? 'stat-card',
          headline,
          data: latestUpstream ?? null,
        },
      }
    },

    output(node, context) {
      const message = resolveTemplate(String(node.config.template ?? ''), {
        env: context.global,
        input: context.initialInput,
        step: context.nodeOutputs,
        vars: context.variables,
      })
      return {
        output: { message },
      }
    },
  }
}
