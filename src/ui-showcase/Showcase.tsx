import { layoutGraph, type LayoutOptions } from '../layout/graphLayout'
import { readGraphValue } from '../editor/documentFile'
import {
  homeSelection,
  pageSelection,
  rememberedSelection,
  type PageSelection,
} from '../routing/pageSelection'
import { useEffect, useRef, useState } from 'react'
import {
  addEdge,
  EdgeText,
  getBezierPath,
  getNodesBounds,
  getStraightPath,
  getSmoothStepPath,
  type EdgeProps,
  type FreeflowInstance,
  Background,
  Controls,
  Panel,
  Freeflow,
  type Edge,
  type Node,
} from '../freeflow/index'
import {
  AnimatedSvgEdge,
  DevTools,
  NodeSearch,
  ZoomSelect,
  ZoomSlider,
} from '../ui/index'
import { BaseNodeExampleView, type BaseNodeExample } from './BaseNodeExamples'
import { DemoWorld } from './DemoWorld'
import { liveFeatures } from './liveFeatures'
import { PlaygroundDemo, PlaygroundDemoPicker } from './PlaygroundDemo'
import type { FlowLineStyle, FlowMotion } from '../ui/components'
import '../ui/styles.css'

type Variant = BaseNodeExample['data']['variant']
type FlowEdge = Edge<{ lineStyle: FlowLineStyle; motion: FlowMotion }>
const palette: Record<Variant, string> = {
  full: 'Base node',
  actions: 'Action bar',
  annotation: 'Annotation',
  simple: 'Simple node',
  database: 'Database schema',
  placeholder: 'Placeholder',
  group: 'Labeled group',
  status: 'Status node',
}
function DataflowConnector(props: EdgeProps<FlowEdge>) {
  const [path, labelX, labelY] =
    props.type === 'straight'
      ? getStraightPath(props)
      : props.type === 'smoothstep'
        ? getSmoothStepPath(props)
        : getBezierPath(props)
  return (
    <>
      <AnimatedSvgEdge
        path={path}
        color={props.selected ? '#8a3887' : '#435fc6'}
        duration="2s"
        style={{}}
        lineStyle={props.data?.lineStyle}
        motion={props.data?.motion}
      />
      {props.label !== undefined && (
        <EdgeText
          x={labelX}
          y={labelY - 6}
          label={props.label}
          pointerEvents="none"
        />
      )}
    </>
  )
}
const edgeTypes = {
  default: DataflowConnector,
  straight: DataflowConnector,
  smoothstep: DataflowConnector,
}
const initialNodes: BaseNodeExample[] = [
  {
    id: 'full',
    type: 'base-node-example',
    position: { x: 30, y: 30 },
    data: {
      label: 'Full Base Node',
      variant: 'full',
      detail: 'Header, content, footer, actions, and connected handles.',
    },
    style: { width: 290, height: 212 },
  },
  {
    id: 'actions',
    type: 'base-node-example',
    position: { x: 390, y: 45 },
    data: {
      label: 'Node with actions',
      variant: 'actions',
      detail: 'Open the actions menu, duplicate this node, or delete it.',
    },
    style: { width: 260, height: 138 },
  },
  {
    id: 'annotation',
    type: 'base-node-example',
    position: { x: 62, y: 300 },
    data: {
      label: 'Annotation',
      variant: 'annotation',
      detail: "Annotate your flows any way you'd like.",
    },
    style: { width: 240, height: 94 },
  },
  {
    id: 'simple',
    type: 'base-node-example',
    position: { x: 420, y: 280 },
    data: {
      label: 'Simple Base Node',
      variant: 'simple',
      detail: '',
    },
    style: { width: 210, height: 70 },
  },
]

const initialEdges: FlowEdge[] = [
  {
    id: 'full-actions',
    type: 'default',
    data: { lineStyle: 'dashed', motion: 'chevrons' },
    source: 'full',
    target: 'actions',
    label: 'actions',
    sourceHandle: 'output',
    targetHandle: 'input',
  },
  {
    id: 'actions-simple',
    type: 'smoothstep',
    data: { lineStyle: 'dotted', motion: 'stream' },
    source: 'actions',
    target: 'simple',
    label: 'result',
    sourceHandle: 'output',
    targetHandle: 'input',
  },
]

const baseNodeExampleTypes = {
  'base-node-example': BaseNodeExampleView,
}

function initialNodeState() {
  if (typeof innerWidth !== 'number' || innerWidth > 600) return initialNodes
  const positions = [
    { x: 20, y: 20 },
    { x: 38, y: 248 },
    { x: 34, y: 408 },
    { x: 45, y: 530 },
  ]
  return initialNodes.map((node, index) => ({
    ...node,
    position: positions[index],
  }))
}

export default function Showcase({
  initial = homeSelection,
}: {
  initial?: PageSelection
} = {}) {
  const Container = 'main'
  const [mobile, setMobile] = useState(
    () => typeof innerWidth === 'number' && innerWidth <= 600,
  )
  useEffect(() => {
    const query = window.matchMedia?.('(max-width: 600px)')
    if (!query) return
    const resize = () => setMobile(query.matches)
    query.addEventListener('change', resize)
    return () => query.removeEventListener('change', resize)
  }, [])
  const [nodes, setNodes] = useState<BaseNodeExample[]>(initialNodeState)
  const [edges, setEdges] = useState(initialEdges)
  const [notice, setNotice] = useState('')
  const stage = useRef<HTMLElement | null>(null)
  const controls = useRef<HTMLDetailsElement | null>(null)
  const [placing, setPlacing] = useState(false)
  const [selection, setSelection] = useState(initial)
  const [boardVisited, setBoardVisited] = useState(initial.demo === 'custom')
  const demo = selection.demo
  const focusedDemo = selection.focus ?? demo
  const demoIndex = liveFeatures.findIndex(
    (feature) => feature.id === focusedDemo,
  )
  const show = (next: PageSelection) => {
    history.pushState({ freeflow: rememberedSelection(next) }, '', '/')
    setSelection(next)
    if (next.demo === 'custom') setBoardVisited(true)
    setPlacing(false)
    if (controls.current) controls.current.open = false
  }
  const chooseDemo = (id: string) => {
    if (
      id === 'custom' ||
      id === 'all' ||
      liveFeatures.some((f) => f.id === id)
    )
      show({ demo: 'custom', focus: id })
    else show({ demo: id })
  }
  useEffect(() => {
    const back = () => setSelection(history.state?.freeflow ?? homeSelection)
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  const navigate = (path: string) => {
    show(pageSelection(new URL(path, location.origin)))
  }
  useEffect(() => {
    function follow(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return
      const link =
        event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank')
        return
      if (!stage.current?.contains(link)) return
      const url = new URL(link.href)
      if (url.origin !== location.origin || url.protocol !== location.protocol)
        return
      const archive = /^\/downloads\/freeflow-([a-z0-9-]+)\.zip$/.exec(
        url.pathname,
      )
      if (archive) {
        setNotice('')
        event.preventDefault()
        void fetch(url, { redirect: 'manual' })
          .then(async (response) => {
            if (!response.ok)
              throw new Error(
                'Project download failed (' + response.status + ').',
              )
            const blob = await response.blob()
            const fileUrl = URL.createObjectURL(blob)
            const downloadLink = document.createElement('a')
            downloadLink.href = fileUrl
            downloadLink.download = 'freeflow-' + archive[1] + '.zip'
            downloadLink.click()
            setTimeout(() => URL.revokeObjectURL(fileUrl), 1000)
          })
          .catch((error: unknown) =>
            setNotice(error instanceof Error ? error.message : String(error)),
          )
        return
      }
      if (
        link.hasAttribute('download') ||
        !/^\/(?:$|examples(?:\/|$)|workspace(?:\/|$)|components\/?$)/.test(
          url.pathname,
        )
      )
        return
      event.preventDefault()
      navigate(url.pathname + url.search)
    }
    document.addEventListener('click', follow)
    return () => document.removeEventListener('click', follow)
  })
  const [variant, setVariant] = useState<Variant>('simple')
  const [connectorRoute, setConnectorRoute] = useState('default')
  const [lineStyle, setLineStyle] = useState<FlowLineStyle>('dashed')
  const [motion, setMotion] = useState<FlowMotion>('chevrons')
  const api = useRef<FreeflowInstance<BaseNodeExample, FlowEdge> | null>(null)
  useEffect(() => {
    if (!placing) return
    const cancel = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlacing(false)
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [placing])
  const sequence = useRef(0)
  const [devtoolsOpen, setDevtoolsOpen] = useState(false)
  const selectNode = (node: Node) => {
    setNodes((current) =>
      current.map((candidate) => ({
        ...candidate,
        selected: candidate.id === node.id,
      })),
    )
    setNotice(
      `Focused ${typeof node.data.label === 'string' ? node.data.label : node.id}`,
    )
  }

  const place = (kind: Variant, screen?: { x: number; y: number }) => {
    const seed = initialNodes.find((n) => n.data.variant === kind)
    const box = stage.current?.getBoundingClientRect()
    const position =
      screen && api.current
        ? api.current.screenToFlowPosition(screen)
        : box && api.current
          ? api.current.screenToFlowPosition({
              x: box.x + box.width / 2,
              y: box.y + box.height / 2,
            })
          : { x: 350, y: 230 }
    const id = crypto.randomUUID()
    const number = ++sequence.current
    setNodes((current) => [
      ...current.map((n) => ({ ...n, selected: false })),
      {
        id,
        type: 'base-node-example',
        position,
        selected: true,
        data: {
          label: palette[kind] + ' ' + number,
          variant: kind,
          detail: seed?.data.detail ?? 'Component details',
        },
        style: seed?.style ?? { width: 215, height: 128 },
      },
    ])
    setPlacing(false)
    setNotice('Added ' + palette[kind] + '.')
  }
  const restyle = (data: {
    lineStyle?: FlowLineStyle
    motion?: FlowMotion
  }) => {
    setEdges((items) =>
      items.map((e) =>
        e.selected
          ? {
              ...e,
              data: {
                lineStyle: e.data?.lineStyle ?? lineStyle,
                motion: e.data?.motion ?? motion,
                ...data,
              },
            }
          : e,
      ),
    )
  }
  const [layout, setLayout] = useState<LayoutOptions['mode'] | 'tree'>('ranked')
  function arrangePlacedNodes() {
    const graph = readGraphValue({ nodes, edges }).graph
    const arranged = layoutGraph(graph, {
      mode: layout === 'tree' ? 'ranked' : layout,
      direction: layout === 'tree' ? 'top-to-bottom' : 'left-to-right',
      origin: { x: 0, y: 0 },
      nodeGap: 60,
      rankGap: 80,
    })
    const positions = new Map(
      arranged.nodes.map(({ id, x, y }) => [id, { x, y }]),
    )
    const next = nodes.map((node) => ({
      ...node,
      position: positions.get(node.id)!,
    }))
    setNodes(next)
    if (controls.current) controls.current.open = false
    const bounds = getNodesBounds(
      arranged.nodes.map((n) => ({
        ...n,
        position: { x: n.x, y: n.y },
        data: {},
      })),
    )
    void api.current?.fitBounds(bounds, {
      padding: '8%',
      minZoom: 0.02,
      maxZoom: 1.15,
    })
  }
  const removeSelected = () => {
    const ids = new Set(nodes.filter((n) => n.selected).map((n) => n.id))
    setNodes((items) => items.filter((n) => !ids.has(n.id)))
    setEdges((items) =>
      items.filter(
        (e) => !e.selected && !ids.has(e.source) && !ids.has(e.target),
      ),
    )
  }
  return (
    <Container className="ff-ui-showcase">
      <section
        className="ff-ui-demo"
        id="playground"
        tabIndex={-1}
        data-template={demo === 'ai' || demo === 'workflow' ? demo : undefined}
        data-playground={demo === 'custom' ? 'canvas' : 'demo'}
        ref={stage}
        aria-label="Component catalog graph demo"
      >
        <a className="ff-docs-link" href="/docs">
          Docs ↗
        </a>
        <div className="ff-play-tools">
          <details ref={controls}>
            <summary>Playground tools</summary>
            <a href="/docs">Documentation</a>
            <PlaygroundDemoPicker
              value={focusedDemo === 'all' ? 'custom' : focusedDemo}
              choose={chooseDemo}
            />
            <div className="ff-play-buttons">
              <button type="button" onClick={() => chooseDemo('custom')}>
                Focus placed nodes
              </button>
              {demoIndex >= 0 && (
                <button
                  type="button"
                  onClick={() =>
                    chooseDemo(
                      demoIndex === 0
                        ? 'custom'
                        : liveFeatures[demoIndex - 1].id,
                    )
                  }
                >
                  Previous demo
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  chooseDemo(
                    liveFeatures[(demoIndex + 1) % liveFeatures.length].id,
                  )
                }
              >
                {demoIndex === -1 ? 'Explore live demos' : 'Next demo'}
              </button>
            </div>
            {demo === 'custom' && (
              <>
                <label>
                  Node type
                  <select
                    value={variant}
                    onChange={(e) => setVariant(e.target.value as Variant)}
                  >
                    {Object.entries(palette).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="ff-play-buttons">
                  <button type="button" onClick={() => place(variant)}>
                    Add at center
                  </button>
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData(
                        'application/freeflow-component',
                        variant,
                      )
                    }
                    onClick={() => {
                      setPlacing(true)
                      if (controls.current) controls.current.open = false
                    }}
                  >
                    Place on canvas
                  </button>
                </div>
                <label>
                  Connector path
                  <select
                    value={connectorRoute}
                    onChange={(event) => {
                      const type = event.target.value
                      setConnectorRoute(type)
                      setEdges((items) =>
                        items.map((e) => (e.selected ? { ...e, type } : e)),
                      )
                    }}
                  >
                    <option value="default">Curved</option>
                    <option value="straight">Straight</option>
                    <option value="smoothstep">Orthogonal</option>
                  </select>
                </label>
                <label>
                  Placed node layout
                  <select
                    value={layout}
                    onChange={(event) =>
                      setLayout(event.target.value as typeof layout)
                    }
                  >
                    <option value="ranked">Ranked</option>
                    <option value="tree">Vertical tree</option>
                    <option value="grid">Grid</option>
                    <option value="radial">Radial</option>
                    <option value="force">Force</option>
                  </select>
                </label>
                <button
                  type="button"
                  disabled={!nodes.length}
                  onClick={arrangePlacedNodes}
                >
                  Apply layout
                </button>
                <label>
                  Connector line
                  <select
                    value={lineStyle}
                    onChange={(e) => {
                      const value = e.target.value as FlowLineStyle
                      setLineStyle(value)
                      restyle({ lineStyle: value })
                    }}
                  >
                    {['solid', 'dashed', 'dotted'].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Flow animation
                  <select
                    value={motion}
                    onChange={(e) => {
                      const value = e.target.value as FlowMotion
                      setMotion(value)
                      restyle({ motion: value })
                    }}
                  >
                    {['pulse', 'stream', 'chevrons', 'none'].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <div className="ff-play-buttons">
                  <button
                    type="button"
                    disabled={
                      !nodes.some((n) => n.selected) &&
                      !edges.some((e) => e.selected)
                    }
                    onClick={removeSelected}
                  >
                    Delete selected
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNodes(initialNodeState())
                      setEdges(initialEdges)
                      setPlacing(false)
                      requestAnimationFrame(() => void api.current?.fitView())
                    }}
                  >
                    Reset canvas
                  </button>
                </div>
              </>
            )}
            <nav className="ff-canvas-nav" aria-label="Template downloads">
              <a href="/downloads/freeflow-workflow.zip" download>
                Workflow source
              </a>
              <a href="/downloads/freeflow-ai.zip" download>
                AI workflow source
              </a>
            </nav>
          </details>
          {demo === 'custom' && (
            <button type="button" onClick={() => chooseDemo('all')}>
              Fit all examples
            </button>
          )}
          {placing && (
            <button type="button" onClick={() => setPlacing(false)}>
              Cancel placement
            </button>
          )}
        </div>
        {(boardVisited || demo === 'custom') && (
          <Freeflow
            style={demo === 'custom' ? undefined : { display: 'none' }}
            onDragOver={(e) => {
              if (
                demo === 'custom' &&
                e.dataTransfer.types.includes('application/freeflow-component')
              )
                e.preventDefault()
            }}
            onDrop={(e) => {
              const kind = e.dataTransfer.getData(
                'application/freeflow-component',
              )
              if (demo === 'custom' && Object.hasOwn(palette, kind)) {
                e.preventDefault()
                place(kind as Variant, { x: e.clientX, y: e.clientY })
              }
            }}
            nodes={nodes}
            edges={edges}
            nodeTypes={baseNodeExampleTypes}
            zoomOnScroll={false}
            panOnScroll
            panOnScrollSpeed={1}
            preventScrolling={false}
            edgeTypes={edgeTypes}
            onEdgeClick={(_, edge) => {
              setConnectorRoute(edge.type ?? 'default')
              if (edge.data) {
                setLineStyle(edge.data.lineStyle)
                setMotion(edge.data.motion)
              }
            }}
            onInit={(instance) => {
              api.current = instance
            }}
            onPaneClick={(event) => {
              if (placing)
                place(variant, { x: event.clientX, y: event.clientY })
            }}
            onConnect={(connection) =>
              setEdges((current) =>
                addEdge(
                  {
                    ...connection,
                    id: crypto.randomUUID(),
                    type: connectorRoute,
                    data: { lineStyle, motion },
                  },
                  current,
                ),
              )
            }

            onNodesChange={(changes) =>
              setNodes((current) => changes.applyTo(current))
            }
            onEdgesChange={(changes) =>
              setEdges((current) => changes.applyTo(current))
            }
            minZoom={0.02}
            maxZoom={3}
            attributionPosition="bottom-center"
          >
            <DemoWorld
              mobile={mobile}
              selection={selection}
              navigate={navigate}
            />
            <Background bgColor="var(--ff-canvas)" />
            <Controls
              position="bottom-left"
              onFitView={() => chooseDemo('all')}
            />
            <Panel
              position="top-left"
              className="ff-ui-showcase__mobile-search"
            >
              <details>
                <summary>Find nodes</summary>
                <NodeSearch onSelect={selectNode} />
                {mobile && (
                  <>
                    <ZoomSlider min={0.02} max={3} step={0.01} />
                    <ZoomSelect zooms={[0.1, 0.25, 0.5, 1, 1.5, 2]} />
                  </>
                )}
              </details>
            </Panel>
            <Panel position="top-right" className="ff-ui-showcase__zoom-panel">
              <ZoomSlider min={0.5} max={2} step={0.1} />
              <ZoomSelect zooms={[0.5, 0.75, 1, 1.25, 1.5, 2]} />
            </Panel>
            <Panel position="bottom-right">
              <DevTools open={devtoolsOpen} onOpenChange={setDevtoolsOpen} />
            </Panel>
          </Freeflow>
        )}
        {demo !== 'custom' && (
          <div
            className="ff-play-exhibit"
            data-section={demo}
            key={[
              demo,
              selection.example,
              selection.workspace,
              selection.room,
            ].join('|')}
          >
            <PlaygroundDemo selection={selection} navigate={navigate} />
          </div>
        )}
        {notice && (
          <output className="ff-ui-showcase__notice" aria-live="polite">
            {notice}
          </output>
        )}
      </section>
    </Container>
  )
}
