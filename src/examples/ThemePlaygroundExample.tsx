import { useCallback, useMemo, useState } from 'react'
import {
  addEdge,
  Background,
  BUILTIN_THEMES,
  Controls,
  Freeflow,
  FreeflowProvider,
  MiniMap,
  resolveTheme,
  themeStyleVariables,
  themeToCss,
  useEdgesState,
  useFreeflowTheme,
  useNodesState,
  type BuiltinEdgePathKind,
  type Connection,
  type Edge,
  type Node,
} from '../freeflow'
import { THEMED_NODE_TYPES } from '../ui/themedNodeTypes'
import type { ThemedCardNodeData } from '../ui/themedNodes'
import './ThemePlaygroundExample.css'

const INITIAL_NODES: Node[] = [
  {
    id: 'callout-intro',
    type: 'themedNote',
    position: { x: 24, y: 18 },
    width: 256,
    height: 98,
    data: {
      title: 'Theme Showcase',
      body: 'Pick any preset above to restyle cards, lanes, decision diamonds, notes, connectors, and grids live.',
    },
  },
  {
    id: 'trig-webhook',
    type: 'themedCard',
    position: { x: 24, y: 160 },
    width: 236,
    height: 104,
    data: {
      kind: 'trigger',
      title: 'Webhook Receiver',
      subtitle: 'Inbound alert stream',
      status: 'active',
      meta: '480/min',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'trig-poller',
    type: 'themedCard',
    position: { x: 24, y: 290 },
    width: 236,
    height: 104,
    data: {
      kind: 'trigger',
      title: 'Health Poller',
      subtitle: 'Regional synthetic probes',
      status: 'active',
      meta: 'every 30s',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'trig-oncall',
    type: 'themedCard',
    position: { x: 24, y: 420 },
    width: 236,
    height: 104,
    data: {
      kind: 'trigger',
      title: 'On-Call Trigger',
      subtitle: 'Manual operator dispatch',
      status: 'standby',
      meta: 'ready',
    } satisfies ThemedCardNodeData,
  },

  {
    id: 'lane-triage',
    type: 'themedLane',
    position: { x: 324, y: 52 },
    width: 556,
    height: 492,
    data: { title: 'Signal Triage' },
    style: { width: 556, height: 492 },
  },
  {
    id: 'task-dedup',
    type: 'themedCard',
    parentId: 'lane-triage',
    extent: 'parent',
    position: { x: 22, y: 56 },
    width: 236,
    height: 104,
    data: {
      kind: 'task',
      title: 'Deduplicator',
      subtitle: 'Collapse alert bursts',
      status: 'active',
      meta: 'p95 18ms',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'data-graph',
    type: 'themedCard',
    parentId: 'lane-triage',
    extent: 'parent',
    position: { x: 22, y: 356 },
    width: 236,
    height: 104,
    data: {
      kind: 'data',
      title: 'Service Catalog',
      subtitle: 'Ownership & SLO map',
      status: 'active',
      meta: '1.2k services',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'ai-classify',
    type: 'themedCard',
    parentId: 'lane-triage',
    extent: 'parent',
    position: { x: 22, y: 206 },
    width: 236,
    height: 104,
    data: {
      kind: 'ai',
      title: 'Impact Classifier',
      subtitle: 'Estimate blast radius',
      status: 'active',
      meta: '94% conf',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'gate-severity',
    type: 'themedDecision',
    parentId: 'lane-triage',
    extent: 'parent',
    position: { x: 372, y: 196 },
    width: 124,
    height: 124,
    data: { title: 'Severity check' },
  },

  {
    id: 'lane-response',
    type: 'themedLane',
    position: { x: 944, y: 52 },
    width: 556,
    height: 492,
    data: { title: 'Automated Response' },
    style: { width: 556, height: 492 },
  },
  {
    id: 'worker-traffic',
    type: 'themedCard',
    parentId: 'lane-response',
    extent: 'parent',
    position: { x: 24, y: 56 },
    width: 236,
    height: 104,
    data: {
      kind: 'worker',
      title: 'Traffic Shifter',
      subtitle: 'Drain degraded region',
      status: 'active',
      meta: 'eu-west',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'worker-trace',
    type: 'themedCard',
    parentId: 'lane-response',
    extent: 'parent',
    position: { x: 24, y: 206 },
    width: 236,
    height: 104,
    data: {
      kind: 'worker',
      title: 'Trace Collector',
      subtitle: 'Capture heap & spans',
      status: 'warning',
      meta: '380 MB',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'verify-slo',
    type: 'themedCard',
    parentId: 'lane-response',
    extent: 'parent',
    position: { x: 24, y: 356 },
    width: 236,
    height: 104,
    data: {
      kind: 'verify',
      title: 'SLO Validator',
      subtitle: 'Verify error budget',
      status: 'active',
      meta: '99.94%',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'gate-recover',
    type: 'themedDecision',
    parentId: 'lane-response',
    extent: 'parent',
    position: { x: 374, y: 196 },
    width: 124,
    height: 124,
    data: { title: 'Recovered?' },
  },

  {
    id: 'out-status',
    type: 'themedCard',
    position: { x: 1568, y: 108 },
    width: 236,
    height: 104,
    data: {
      kind: 'target',
      title: 'Status Page',
      subtitle: 'Publish incident update',
      status: 'active',
      meta: 'auto',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'out-postmortem',
    type: 'themedCard',
    position: { x: 1568, y: 246 },
    width: 236,
    height: 104,
    data: {
      kind: 'target',
      title: 'Postmortem Draft',
      subtitle: 'Assemble timeline doc',
      status: 'standby',
      meta: 'queued',
    } satisfies ThemedCardNodeData,
  },
  {
    id: 'out-pager',
    type: 'themedCard',
    position: { x: 1568, y: 384 },
    width: 236,
    height: 104,
    data: {
      kind: 'target',
      title: 'Escalation Desk',
      subtitle: 'Page primary responder',
      status: 'warning',
      meta: '1 open',
    } satisfies ThemedCardNodeData,
  },
]

const WIRE_ARROW = { type: 'arrowclosed' as const, width: 14, height: 14 }

const INITIAL_EDGES: Edge[] = [
  {
    id: 'w-1',
    source: 'trig-webhook',
    target: 'task-dedup',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-2',
    source: 'trig-poller',
    target: 'task-dedup',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-3',
    source: 'trig-oncall',
    target: 'ai-classify',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    className: 'dashed',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-4',
    source: 'task-dedup',
    target: 'ai-classify',
    sourceHandle: 'out-bottom',
    targetHandle: 'in-top',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-5',
    source: 'data-graph',
    target: 'gate-severity',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    label: 'topology',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-6',
    source: 'ai-classify',
    target: 'gate-severity',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    label: 'score',
    animated: true,
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-7',
    source: 'gate-severity',
    target: 'worker-traffic',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    label: 'sev-1',
    animated: true,
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-8',
    source: 'gate-severity',
    target: 'worker-trace',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-9',
    source: 'worker-traffic',
    target: 'gate-recover',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-10',
    source: 'worker-trace',
    target: 'verify-slo',
    sourceHandle: 'out-bottom',
    targetHandle: 'in-top',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-11',
    source: 'verify-slo',
    target: 'gate-recover',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    label: 'metrics',
    animated: true,
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-12',
    source: 'gate-recover',
    target: 'out-status',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    label: 'resolved',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-13',
    source: 'gate-recover',
    target: 'out-postmortem',
    sourceHandle: 'out-right',
    targetHandle: 'in-left',
    className: 'dashed',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-14',
    source: 'gate-recover',
    target: 'out-pager',
    sourceHandle: 'out-bottom',
    targetHandle: 'in-left',
    label: 'escalate',
    markerEnd: WIRE_ARROW,
  },
  {
    id: 'w-15',
    source: 'gate-recover',
    target: 'worker-traffic',
    sourceHandle: 'out-bottom',
    targetHandle: 'in-left',
    label: 'recheck',
    className: 'dashed',
    markerEnd: WIRE_ARROW,
  },
]

const EDGE_STYLE_OPTIONS: ReadonlyArray<
  readonly [BuiltinEdgePathKind, string]
> = [
  ['smoothstep', 'Rounded step'],
  ['default', 'Curved'],
  ['step', 'Orthogonal'],
  ['straight', 'Direct'],
]

function ThemePlaygroundInner() {
  const outerTheme = useFreeflowTheme()
  const [localSelection, setLocalSelection] = useState<{
    outerId: string | undefined
    id: string
  } | null>(null)
  const themeId =
    localSelection && localSelection.outerId === outerTheme?.id
      ? localSelection.id
      : (outerTheme?.id ?? 'flowchart')
  const setThemeId = useCallback(
    (id: string) => setLocalSelection({ outerId: outerTheme?.id, id }),
    [outerTheme?.id],
  )
  const [edgeType, setEdgeType] = useState<BuiltinEdgePathKind>('smoothstep')
  const [animateEdges, setAnimateEdges] = useState(true)
  const [showMiniMap, setShowMiniMap] = useState(true)
  const [exportNotice, setExportNotice] = useState('')
  const [nodes, , onNodesChange] = useNodesState(INITIAL_NODES)
  const [edges, setEdges, onEdgesChange] = useEdgesState(INITIAL_EDGES)

  const activeTheme = useMemo(() => resolveTheme(themeId), [themeId])
  const shellStyle = useMemo(
    () => themeStyleVariables(activeTheme),
    [activeTheme],
  )

  const renderedEdges = useMemo(
    () =>
      edges.map((edge) => ({
        ...edge,
        type: edgeType,
        animated: animateEdges,
      })),
    [edges, edgeType, animateEdges],
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((current) =>
        addEdge(
          {
            ...connection,
            markerEnd: WIRE_ARROW,
          },
          current,
        ),
      )
    },
    [setEdges],
  )

  const handleExportCss = useCallback(() => {
    const css = themeToCss(activeTheme)
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(css)
        .then(
          () => setExportNotice('Copied to clipboard'),
          () => setExportNotice('Clipboard unavailable'),
        )
        .finally(() => {
          setTimeout(() => setExportNotice(''), 2000)
        })
    } else {
      setExportNotice('Clipboard unavailable')
      setTimeout(() => setExportNotice(''), 2000)
    }
  }, [activeTheme])

  return (
    <div
      className={[
        'ff-theme-playground',
        animateEdges ? 'ff-theme--animate-explicit' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={shellStyle}
      data-active-theme={activeTheme.id}
    >
      <div
        className="ff-theme-playground__bar"
        role="toolbar"
        aria-label="Theme playground controls"
      >
        <fieldset
          className="ff-theme-playground__themes"
          aria-label="Theme presets"
        >
          {BUILTIN_THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className="ff-theme-playground__btn"
              aria-pressed={theme.id === activeTheme.id}
              onClick={() => setThemeId(theme.id)}
              style={{ fontFamily: theme.tokens['--ff-th-font-body'] }}
            >
              <span
                className="ff-theme-playground__swatches"
                aria-hidden="true"
              >
                {theme.swatches.map((color, idx) => (
                  <i key={idx} style={{ background: color }} />
                ))}
              </span>
              {theme.name}
            </button>
          ))}
        </fieldset>

        <div className="ff-theme-playground__opts">
          <select
            className="ff-theme-playground__select"
            aria-label="Edge style"
            value={edgeType}
            onChange={(event) =>
              setEdgeType(event.target.value as BuiltinEdgePathKind)
            }
          >
            {EDGE_STYLE_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <label className="ff-theme-playground__check">
            <input
              type="checkbox"
              checked={animateEdges}
              onChange={(event) => setAnimateEdges(event.target.checked)}
            />
            Animate
          </label>

          <label className="ff-theme-playground__check">
            <input
              type="checkbox"
              checked={showMiniMap}
              onChange={(event) => setShowMiniMap(event.target.checked)}
            />
            Minimap
          </label>

          <button
            type="button"
            className="ff-theme-playground__tool"
            onClick={handleExportCss}
          >
            {exportNotice || 'Export theme CSS'}
          </button>
        </div>
      </div>

      <div className="ff-theme-playground__stage">
        <Freeflow
          theme={activeTheme}
          nodes={nodes}
          edges={renderedEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={THEMED_NODE_TYPES}
          fitView
          fitViewOptions={{ padding: 0.1 }}
          minZoom={0.25}
          maxZoom={2}
        >
          <Background />
          <Controls showInteractive={false} />
          {showMiniMap ? (
            <MiniMap
              pannable
              zoomable
              nodeColor={(node) => {
                if (node.type === 'themedLane') return 'transparent'
                const role =
                  node.type === 'themedDecision'
                    ? 'gate'
                    : ((node.data as { kind?: string }).kind ?? 'target')
                return (
                  activeTheme.tokens[`--ff-th-role-${role}`] ??
                  activeTheme.tokens['--ff-th-card-stroke'] ??
                  '#cccccc'
                )
              }}
              nodeStrokeColor={activeTheme.tokens['--ff-th-card-stroke']}
            />
          ) : null}
        </Freeflow>
      </div>
    </div>
  )
}

export default function ThemePlaygroundExample() {
  return (
    <FreeflowProvider>
      <ThemePlaygroundInner />
    </FreeflowProvider>
  )
}
