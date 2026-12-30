import type { FlowEdge, FlowNode, Graph } from '../freeflow/canvas/model'

interface GraphTemplate {
  id: string
  name: string
  description: string
  graph: Graph
}

function cloneGraph(graph: Graph): Graph {
  return structuredClone(graph)
}

const workflowNodes: FlowNode[] = [
  {
    id: 'idea',
    label: 'Product idea',
    kind: 'input',
    x: 40,
    y: 160,
    width: 184,
    height: 92,
    color: '#a374c7',
  },
  {
    id: 'research',
    label: 'User research',
    kind: 'process',
    x: 300,
    y: 64,
    width: 184,
    height: 92,
    color: '#6d91c4',
  },
  {
    id: 'prototype',
    label: 'Prototype',
    kind: 'process',
    x: 300,
    y: 256,
    width: 184,
    height: 92,
    color: '#5c9d91',
  },
  {
    id: 'review',
    label: 'Launch review',
    kind: 'decision',
    x: 560,
    y: 160,
    width: 184,
    height: 92,
    color: '#ce9b46',
  },
  {
    id: 'release',
    label: 'Release',
    kind: 'output',
    x: 820,
    y: 160,
    width: 184,
    height: 92,
    color: '#d38874',
  },
]

const workflowEdges: FlowEdge[] = [
  {
    id: 'idea-research',
    source: 'idea',
    target: 'research',
    label: 'Discover',
    type: 'bezier',
  },
  {
    id: 'idea-prototype',
    source: 'idea',
    target: 'prototype',
    label: 'Build',
    type: 'bezier',
  },
  {
    id: 'research-review',
    source: 'research',
    target: 'review',
    label: 'Insights',
    type: 'bezier',
  },
  {
    id: 'prototype-review',
    source: 'prototype',
    target: 'review',
    label: 'Candidate',
    type: 'bezier',
  },
  {
    id: 'review-release',
    source: 'review',
    target: 'release',
    label: 'Approved',
    type: 'bezier',
  },
]

const GRAPH_TEMPLATES: readonly GraphTemplate[] = [
  {
    id: 'product-release',
    name: 'Product release',
    description:
      'Move a product idea through discovery, prototyping, review, and release.',
    graph: { nodes: workflowNodes, edges: workflowEdges },
  },
  {
    id: 'blank',
    name: 'Blank canvas',
    description: 'Start with an empty canvas.',
    graph: { nodes: [], edges: [] },
  },
  {
    id: 'incident-response',
    name: 'Incident response',
    description: 'Triage and resolve a production incident.',
    graph: {
      nodes: [
        {
          id: 'alert',
          label: 'Alert',
          kind: 'trigger',
          x: 40,
          y: 140,
          width: 170,
          height: 88,
          color: '#d38874',
        },
        {
          id: 'triage',
          label: 'Triage',
          kind: 'process',
          x: 290,
          y: 140,
          width: 170,
          height: 88,
          color: '#ce9b46',
        },
        {
          id: 'mitigate',
          label: 'Mitigate',
          kind: 'process',
          x: 540,
          y: 64,
          width: 170,
          height: 88,
          color: '#6d91c4',
        },
        {
          id: 'resolve',
          label: 'Resolve',
          kind: 'output',
          x: 790,
          y: 140,
          width: 170,
          height: 88,
          color: '#5c9d91',
        },
      ],
      edges: [
        {
          id: 'alert-triage',
          source: 'alert',
          target: 'triage',
          label: '',
          type: 'step',
        },
        {
          id: 'triage-mitigate',
          source: 'triage',
          target: 'mitigate',
          label: 'Severe',
          type: 'step',
        },
        {
          id: 'mitigate-resolve',
          source: 'mitigate',
          target: 'resolve',
          label: '',
          type: 'step',
        },
      ],
    },
  },
]

export function getTemplate(templateId: string): Graph {
  const template = GRAPH_TEMPLATES.find(
    (candidate) => candidate.id === templateId,
  )
  if (!template) throw new Error(`Unknown template: ${templateId}`)
  return cloneGraph(template.graph)
}
