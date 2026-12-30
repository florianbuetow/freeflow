import {
  useCallback,
  useMemo,
  useId,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  Panel,
  experimental_useOnNodesChangeMiddleware,
  experimental_useOnEdgesChangeMiddleware,
  type NodeChange,
  type EdgeChange,
  type PanelPosition,
  Handle,
  useNodeId,
  useEdges,
  useNodes,
  useFreeflow,
  useViewport,
  type Edge,
  type Node,
} from '../freeflow/index'

export type Status = 'idle' | 'waiting' | 'running' | 'success' | 'error'
export type HandlePosition = 'left' | 'right' | 'top' | 'bottom'

function nodeLabel(node: Node): string {
  const label = node.data.label
  return typeof label === 'string' && label.length > 0 ? label : node.id
}

function nodeDimensions(node: Node): { width: number; height: number } {
  const width =
    node.measured?.width ??
    node.width ??
    (typeof node.style?.width === 'number' ? node.style.width : 150)
  const height =
    node.measured?.height ??
    node.height ??
    (typeof node.style?.height === 'number' ? node.style.height : 48)
  return { width, height }
}

export function NodeSearch({
  onSelect,
}: { onSelect?: (node: Node) => void } = {}) {
  const [query, setQuery] = useState('')
  const nodes = useNodes()
  const api = useFreeflow()
  const matches = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase()
    if (normalized.length === 0) return nodes
    return nodes.filter((node) =>
      nodeLabel(node).toLocaleLowerCase().includes(normalized),
    )
  }, [nodes, query])

  const focusNode = (node: Node) => {
    const dimensions = nodeDimensions(node)
    void api.setCenter(
      (api.getInternalNode(node.id)?.internals.positionAbsolute.x ??
        node.position.x) +
        dimensions.width / 2,
      (api.getInternalNode(node.id)?.internals.positionAbsolute.y ??
        node.position.y) +
        dimensions.height / 2,
    )
    onSelect?.(node)
  }

  return (
    <section className="ff-ui-search" aria-label="Node search">
      <label>
        Search nodes
        <input
          value={query}
          placeholder="Find a node"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <ul aria-label="Matching nodes">
        {matches.map((node) => (
          <li key={node.id}>
            <button type="button" onClick={() => focusNode(node)}>
              {nodeLabel(node)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ZoomSlider({
  min,
  max,
  step,
}: {
  min: number
  max: number
  step: number
}) {
  const viewport = useViewport()
  const api = useFreeflow()
  return (
    <label className="ff-ui-zoom-slider">
      Zoom
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={viewport.zoom}
        onChange={(event) => void api.zoomTo(event.target.valueAsNumber)}
      />
      <output>{Math.round(viewport.zoom * 100)}%</output>
    </label>
  )
}

export function ZoomSelect({ zooms }: { zooms: readonly number[] }) {
  const viewport = useViewport()
  const api = useFreeflow()
  return (
    <label className="ff-ui-zoom-select">
      Zoom level
      <select
        aria-label="Zoom level"
        value={viewport.zoom}
        onChange={(event) => void api.zoomTo(Number(event.target.value))}
      >
        {zooms.map((zoom) => (
          <option key={zoom} value={zoom}>
            {Math.round(zoom * 100)}%
          </option>
        ))}
      </select>
    </label>
  )
}

function DevInspector() {
  const nodes = useNodes(),
    edges = useEdges(),
    vp = useViewport()
  const [tab, setTab] = useState<'Nodes' | 'Changes' | 'Viewport'>('Nodes'),
    [log, setLog] = useState<string[]>([])
  const record = useCallback(
    (kind: string, changes: (NodeChange | EdgeChange)[]) => {
      const lines = changes.map(
        (c) => kind + ' ' + ('id' in c ? c.id : c.item.id) + ' · ' + c.type,
      )
      setLog((old) => [...lines, ...old].slice(0, 100))
    },
    [],
  )
  experimental_useOnNodesChangeMiddleware<Node>(
    useCallback(
      (changes) => {
        record('Node', changes)
        return changes
      },
      [record],
    ),
  )
  experimental_useOnEdgesChangeMiddleware<Edge>(
    useCallback(
      (changes) => {
        record('Edge', changes)
        return changes
      },
      [record],
    ),
  )
  return (
    <>
      <dl>
        <div>
          <dt>Nodes</dt>
          <dd>{nodes.length}</dd>
        </div>
        <div>
          <dt>Edges</dt>
          <dd>{edges.length}</dd>
        </div>
        <div>
          <dt>Zoom</dt>
          <dd>{Math.round(vp.zoom * 100)}%</dd>
        </div>
      </dl>
      <nav aria-label="Inspector views">
        {(['Nodes', 'Changes', 'Viewport'] as const).map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      {tab === 'Nodes' ? (
        <ul>
          {nodes.map((n) => (
            <li key={n.id}>
              <details>
                <summary>{nodeLabel(n)}</summary>
                <pre>
                  {JSON.stringify(
                    {
                      id: n.id,
                      type: n.type,
                      position: n.position,
                      dimensions: nodeDimensions(n),
                      selected: !!n.selected,
                      data: n.data,
                    },
                    null,
                    2,
                  )}
                </pre>
              </details>
            </li>
          ))}
        </ul>
      ) : tab === 'Changes' ? (
        <>
          <button onClick={() => setLog([])}>Clear log</button>
          <ol>
            {log.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </>
      ) : (
        <pre>{JSON.stringify(vp, null, 2)}</pre>
      )}
    </>
  )
}
export function DevTools({
  open,
  onOpenChange,
  position,
}: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  position?: PanelPosition
} = {}) {
  const [local, setLocal] = useState(false),
    visible = open ?? local
  const panel = (
    <aside className="ff-ui-devtools" aria-label="Flow devtools">
      <button
        onClick={() => {
          setLocal(!visible)
          onOpenChange?.(!visible)
        }}
      >
        {visible ? 'Hide devtools' : 'Show devtools'}
      </button>
      {visible && <DevInspector />}
    </aside>
  )
  return position ? <Panel position={position}>{panel}</Panel> : panel
}
export function StatusIndicator({
  status,
  label,
}: {
  status: Status
  label: string
}) {
  return (
    <span className={`ff-ui-status ff-ui-status--${status}`}>
      <span aria-hidden="true" />
      {label}
    </span>
  )
}

export function Appendix({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <details className="ff-ui-appendix">
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  )
}

export function Tooltip({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <span className="ff-ui-tooltip">
      {children}
      <span role="tooltip">{label}</span>
    </span>
  )
}

export function PlaceholderNode({
  label,
  onAdd,
}: {
  label: string
  onAdd: () => void
}) {
  return (
    <button type="button" className="ff-ui-placeholder" onClick={onAdd}>
      Add {label}
    </button>
  )
}

export function LabeledGroupNode({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <section className="ff-ui-labeled-group" aria-label={label}>
      <header>{label}</header>
      <div>{children}</div>
    </section>
  )
}

export interface DatabaseColumn {
  name: string
  type: string
  primaryKey: boolean
}

export function DatabaseSchemaNode({
  table,
  columns,
}: {
  table: string
  columns: readonly DatabaseColumn[]
}) {
  const id = useNodeId()
  return (
    <section className="ff-ui-database" aria-label={`${table} database table`}>
      <header>{table}</header>
      <ul>
        {columns.map((column) => (
          <li key={column.name} style={{ position: 'relative' }}>
            {id && (
              <>
                <Handle
                  type="target"
                  position="left"
                  id={'in-' + column.name}
                  aria-label={'Connect to ' + column.name}
                />
                <Handle
                  type="source"
                  position="right"
                  id={'out-' + column.name}
                  aria-label={'Connect from ' + column.name}
                />
              </>
            )}
            <strong>
              {column.primaryKey ? 'PK ' : ''}
              {column.name}
            </strong>
            <span>{column.type}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function LabeledHandle({
  id,
  label,
  position,
  type,
  onConnect,
}: {
  id: string
  label: string
  position: HandlePosition
  type: 'source' | 'target'
  onConnect: (id: string) => void
}) {
  const nodeId = useNodeId()
  if (nodeId)
    return (
      <span className="ff-ui-port">
        <Handle
          id={id}
          type={type}
          position={position}
          aria-label={label}
          onClick={() => onConnect(id)}
        />
        {label}
      </span>
    )
  return (
    <button
      type="button"
      className={`ff-ui-handle ff-ui-handle--${position}`}
      data-handle-id={id}
      data-handle-type={type}
      aria-label={`${type} handle ${label}`}
      onClick={() => onConnect(id)}
    >
      <span className="ff-connector" />
      {label}
    </button>
  )
}

export function ButtonHandle({
  id,
  label,
  position,
  onConnect,
}: {
  id: string
  label: string
  position: HandlePosition
  onConnect: (id: string) => void
}) {
  const nodeId = useNodeId()
  if (nodeId)
    return (
      <span className="ff-ui-port">
        <Handle
          id={id}
          type={'source'}
          position={position}
          aria-label={label}
          onClick={() => onConnect(id)}
        />
        {label}
      </span>
    )
  return (
    <button
      type="button"
      className={`ff-ui-button-handle ff-ui-button-handle--${position}`}
      data-handle-id={id}
      aria-label={label}
      onClick={() => onConnect(id)}
    >
      {label}
    </button>
  )
}

export function BaseHandle({
  id,
  position,
  type,
  label,
  onConnect,
}: {
  id: string
  position: HandlePosition
  type: 'source' | 'target'
  label: string
  onConnect: (id: string) => void
}) {
  const nodeId = useNodeId()
  if (nodeId)
    return (
      <span className="ff-ui-port">
        <Handle
          id={id}
          type={type}
          position={position}
          aria-label={label}
          onClick={() => onConnect(id)}
        />
        {null}
      </span>
    )
  return (
    <button
      type="button"
      className={`ff-connector ff-ui-base-handle ff-ui-base-handle--${position}`}
      data-handle-id={id}
      data-handle-type={type}
      aria-label={`${type} handle ${label}`}
      onClick={() => onConnect(id)}
    />
  )
}

function pathMidpoint(path: string): { x: number; y: number } {
  const values = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number)
  if (!values || values.length < 4) {
    throw new Error('Edge path must include at least two coordinates')
  }
  return {
    x: (values[0] + values[values.length - 2]) / 2,
    y: (values[1] + values[values.length - 1]) / 2,
  }
}

export function EdgeWithButton({
  path,
  actionLabel,
  onAction,
}: {
  path: string
  actionLabel: string
  onAction: () => void
}) {
  const midpoint = pathMidpoint(path)
  return (
    <g className="ff-ui-edge-button">
      <path d={path} />
      <foreignObject
        x={midpoint.x - 34}
        y={midpoint.y - 16}
        width="68"
        height="32"
      >
        <button type="button" aria-label={actionLabel} onClick={onAction}>
          {actionLabel}
        </button>
      </foreignObject>
    </g>
  )
}

export function EdgeWithData({ path, label }: { path: string; label: string }) {
  const midpoint = pathMidpoint(path)
  return (
    <g className="ff-ui-edge-data">
      <path d={path} />
      <text x={midpoint.x} y={midpoint.y - 8} textAnchor="middle">
        {label}
      </text>
    </g>
  )
}

export function EdgeWithNodeData({
  path,
  sourceData,
  targetData,
}: {
  path: string
  sourceData: string
  targetData: string
}) {
  return <EdgeWithData path={path} label={`${sourceData} → ${targetData}`} />
}

export type FlowLineStyle = 'solid' | 'dashed' | 'dotted'
export type FlowMotion = 'pulse' | 'stream' | 'chevrons' | 'none'

export function AnimatedSvgEdge({
  path,
  color,
  duration,
  style,
  lineStyle = 'solid',
  motion = 'pulse',
}: {
  path: string
  color: string
  duration: string
  style: CSSProperties
  lineStyle?: FlowLineStyle
  motion?: FlowMotion
}) {
  const marker = useId()
  const pattern =
    lineStyle === 'dashed' ? '8 6' : lineStyle === 'dotted' ? '1 6' : undefined
  return (
    <g
      className="ff-ui-animated-edge"
      data-motion={motion}
      data-line={lineStyle}
      style={style}
      pointerEvents="none"
    >
      <defs>
        <marker
          id={marker}
          viewBox="0 0 12 12"
          refX="11"
          refY="6"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <polygon points="1,1 11,6 1,11 4,6" fill={color} />
        </marker>
      </defs>
      <path
        className={
          pattern && motion !== 'none'
            ? 'freeflow__edge-path ff-flow-march'
            : 'freeflow__edge-path'
        }
        style={
          pattern && motion !== 'none'
            ? ({
                animationDuration: duration,
                '--ff-flow-offset': lineStyle === 'dashed' ? '-56px' : '-28px',
              } as CSSProperties)
            : undefined
        }
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={pattern}
        markerEnd={'url(#' + marker + ')'}
      />
      {motion === 'pulse' && (
        <circle className="ff-flow-motion" r="4" fill={color}>
          <animateMotion dur={duration} repeatCount="indefinite" path={path} />
        </circle>
      )}
      {motion === 'stream' && !pattern && (
        <path
          className="ff-flow-motion"
          d={path}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="4 32"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="36"
            to="0"
            dur={duration}
            repeatCount="indefinite"
          />
        </path>
      )}
      {motion === 'chevrons' && (
        <g className="ff-flow-motion" fill={color}>
          <polygon points="-5,-5 3,0 -5,5 -2,0" />
          <animateMotion
            dur={duration}
            repeatCount="indefinite"
            rotate="auto"
            path={path}
          />
        </g>
      )}
    </g>
  )
}
