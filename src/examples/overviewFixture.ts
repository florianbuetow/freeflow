import type { FlowNode, Graph } from '../freeflow/canvas/model'
function node(
  id: string,
  label: string,
  kind: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: Record<string, unknown> = {},
): FlowNode {
  return {
    id,
    label,
    kind,
    x,
    y,
    width,
    height,
    color: '#475569',
    freeflow: options,
  }
}
const note = (
  id: string,
  label: string,
  x: number,
  y: number,
  height: number,
) =>
  node(id, label, 'annotation', x, y, 200, height, {
    handles: [],
    draggable: false,
    selectable: false,
    deletable: false,
    connectable: false,
  })
export function overviewFixture(): Graph {
  return {
    nodes: [
      note(
        'guide-flow',
        '1. Move the release brief, build check, and publication step.',
        -280,
        -90,
        104,
      ),
      node('release-brief', 'Release brief', 'input', -20, -70, 170, 56),
      node('verify-build', 'Verify build', 'process', 250, -70, 170, 56),
      node('publish-release', 'Publish release', 'output', 520, -70, 170, 56),
      note(
        'guide-checklist',
        '2. Select either checklist item to reveal its own controls.',
        -280,
        180,
        104,
      ),
      node('launch-checklist', 'Launch checklist', 'group', -20, 140, 520, 260),
      {
        ...node('release-signal', '🧭', 'symbol', 40, 220, 110, 90, {
          extent: 'parent',
          sourcePosition: 'right',
          targetPosition: 'left',
        }),
        parentId: 'launch-checklist',
      },
      {
        ...node(
          'release-gate',
          'Release gate',
          'resizable',
          260,
          210,
          130,
          100,
          {
            extent: 'parent',
            targetPosition: 'left',
          },
        ),
        parentId: 'launch-checklist',
      },
      note(
        'guide-readouts',
        '3. Resize the gate or move the risk marker to update these readouts.',
        -280,
        510,
        116,
      ),
      node('gate-size', 'Gate size', 'dimensions', 300, 510, 180, 138, {
        handles: [{ type: 'target', position: 'top', x: 90, y: 0 }],
      }),
      node('risk-marker', 'Risk marker', 'coordinates', 40, 520, 120, 120, {
        handles: [{ type: 'target', position: 'left', x: 0, y: 60 }],
      }),
    ],
    edges: [
      ['release-brief', 'verify-build', 'step'],
      ['verify-build', 'publish-release', 'bezier'],
      ['verify-build', 'release-signal', 'step'],
      ['release-signal', 'release-gate', 'straight'],
      ['release-gate', 'gate-size', 'bezier'],
      ['release-gate', 'risk-marker', 'bezier'],
    ].map(([source, target, type], i) => ({
      id: 'overview-' + i,
      source,
      target,
      type: type as 'step' | 'bezier' | 'straight',
      label: '',
      freeflow: {
        sourceHandle: i === 4 ? 'a' : i === 5 ? 'b' : null,
        animated: i === 5,
      },
    })),
  }
}
export function whiteboardFixture(eraser: boolean): Graph {
  return {
    nodes: [
      node('1', 'Collect notes', 'input', 0, 0, 174, 64),
      node('2', 'Sort ideas', 'process', 292, 74, 168, 64),
    ],
    edges: eraser
      ? [
          {
            id: 'notes-to-ideas',
            source: '1',
            target: '2',
            type: 'bezier',
            label: '',
          },
        ]
      : [],
  }
}

export function overviewWithPorts(graph: Graph): Graph {
  return {
    ...graph,
    nodes: graph.nodes.map((n) =>
      n.kind === 'resizable'
        ? {
            ...n,
            freeflow: {
              ...n.freeflow,
              handles: [
                {
                  type: 'target',
                  position: 'left',
                  x: 0,
                  y: n.height / 2,
                },
                ...['a', 'b'].map((id, i) => ({
                  id,
                  type: 'source',
                  position: 'bottom',
                  x: (n.width * (i + 1)) / 3,
                  y: n.height,
                })),
              ],
            },
          }
        : n.freeflow
          ? n
          : { ...n, freeflow: {} },
    ),
  }
}
