import type { FlowNode, Graph } from '../freeflow/canvas/model'

const card = { width: 154, height: 68 }

type Port = {
  id: string
  type: 'source' | 'target'
  side?: 'left' | 'right'
}

function service(
  id: string,
  label: string,
  x: number,
  y: number,
  ports: readonly Port[],
  color: string,
): FlowNode {
  const grouped = new Map<'left' | 'right', Port[]>([
    [
      'left',
      ports.filter(
        (port) =>
          (port.side ?? (port.type === 'target' ? 'left' : 'right')) === 'left',
      ),
    ],
    [
      'right',
      ports.filter(
        (port) =>
          (port.side ?? (port.type === 'target' ? 'left' : 'right')) ===
          'right',
      ),
    ],
  ])
  const handles: Array<{
    id: string
    type: 'source' | 'target'
    position: 'left' | 'right'
    x: number
    y: number
  }> = []
  for (const [position, sidePorts] of grouped) {
    sidePorts.forEach((port, index) => {
      handles.push({
        id: port.id,
        type: port.type,
        position,
        x: position === 'right' ? card.width : 0,
        y: (card.height * (index + 1)) / (sidePorts.length + 1),
      })
    })
  }
  return {
    id,
    x,
    y,
    ...card,
    label,
    kind: 'process',
    color,
    freeflow: { handles },
  }
}

const nodes = [
  service(
    'intake',
    'Webhook Intake',
    0,
    40,
    [
      { id: 'validate', type: 'source' },
      { id: 'normalize', type: 'source' },
      { id: 'audit', type: 'source' },
    ],
    '#627cb1',
  ),
  service(
    'validator',
    'Policy Check',
    196,
    -130,
    [
      { id: 'request', type: 'target' },
      { id: 'valid', type: 'source' },
      { id: 'reject', type: 'source' },
    ],
    '#8a6aac',
  ),
  service(
    'normalizer',
    'Payload Cleanup',
    196,
    65,
    [
      { id: 'payload', type: 'target' },
      { id: 'clean', type: 'source' },
      { id: 'invalid', type: 'source' },
    ],
    '#4f8e83',
  ),
  service(
    'archive',
    'Audit Archive',
    196,
    260,
    [
      { id: 'record', type: 'target' },
      { id: 'stored', type: 'source' },
    ],
    '#9a744d',
  ),
  service(
    'publisher',
    'Release Queue',
    438,
    -35,
    [
      { id: 'validated', type: 'target' },
      { id: 'clean', type: 'target' },
      { id: 'queued', type: 'source' },
    ],
    '#508469',
  ),
  service(
    'alerts',
    'Operations Inbox',
    438,
    205,
    [
      { id: 'rejected', type: 'target' },
      { id: 'invalid', type: 'target' },
      { id: 'audit', type: 'target' },
    ],
    '#a45d60',
  ),
]

const connections = [
  ['intake', 'validate', 'validator', 'request'],
  ['intake', 'normalize', 'normalizer', 'payload'],
  ['intake', 'audit', 'archive', 'record'],
  ['validator', 'valid', 'publisher', 'validated'],
  ['validator', 'reject', 'alerts', 'rejected'],
  ['normalizer', 'clean', 'publisher', 'clean'],
  ['normalizer', 'invalid', 'alerts', 'invalid'],
  ['archive', 'stored', 'alerts', 'audit'],
] as const

export const routedPortsGraph: Graph = {
  nodes,
  edges: connections.map(([source, sourceHandle, target, targetHandle]) => ({
    id: `${source}:${sourceHandle}->${target}:${targetHandle}`,
    source,
    target,
    label: '',
    type: 'step',
    freeflow: { sourceHandle, targetHandle },
  })),
}

const routeMargin = 20
const left = Math.min(...nodes.map((node) => node.x)) - routeMargin
const top = Math.min(...nodes.map((node) => node.y)) - routeMargin
const right =
  Math.max(...nodes.map((node) => node.x + node.width)) + routeMargin
const bottom =
  Math.max(...nodes.map((node) => node.y + node.height)) + routeMargin

export const routedPortsFit = [
  { x: left, y: top, width: right - left, height: bottom - top },
]
