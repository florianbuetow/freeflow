import { useState } from 'react'
import type { FlowNode, Graph } from '../freeflow/canvas/model'
import { NodeResizeControl } from '../freeflow/nodeComponents'
const minimumSize = 40
const maximumSize = 130

function DimensionField({
  axis,
  value,
  resize,
}: {
  axis: 'width' | 'height'
  value: number
  resize: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label>
      Node {axis}
      <input
        className="nodrag"
        type="number"
        min={minimumSize}
        max={maximumSize}
        value={draft ?? value}
        onChange={(event) => {
          setDraft(event.target.value)
          const next = event.target.valueAsNumber
          if (next >= minimumSize && next <= maximumSize) resize(next)
        }}
        onBlur={(event) => {
          const next = event.target.valueAsNumber
          if (Number.isFinite(next) && next !== value)
            resize(Math.min(maximumSize, Math.max(minimumSize, next)))
          setDraft(null)
        }}
      />
    </label>
  )
}
export function OverviewContent({
  node,
  graph,
  selected,
  change,
}: {
  node: FlowNode
  graph: Graph
  selected: boolean
  change: (graph: Graph) => void
}) {
  const update = (id: string, attrs: Partial<FlowNode>) =>
    change({
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === id ? { ...n, ...attrs } : n)),
    })
  if (node.kind === 'symbol')
    return (
      <>
        {node.label}
        {selected && (
          <span
            role="toolbar"
            aria-label="Node symbol"
            className="overview-symbols"
          >
            {['🧭', '🧪', '✅'].map((symbol) => (
              <button
                type="button"
                key={symbol}
                onClick={() => update(node.id, { label: symbol })}
              >
                {symbol}
              </button>
            ))}
          </span>
        )}
      </>
    )
  if (node.kind === 'resizable')
    return (
      <>
        {node.label}
        {selected &&
          (
            ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
          ).map((position) => (
            <NodeResizeControl
              key={position}
              nodeId={node.id}
              position={position}
              minWidth={minimumSize}
              minHeight={minimumSize}
              maxWidth={maximumSize}
              maxHeight={maximumSize}
              aria-label={'Resize from ' + position}
            />
          ))}
      </>
    )
  if (node.kind === 'coordinates')
    return 'Risk x:' + Math.round(node.x) + ' y:' + Math.round(node.y)
  if (node.kind === 'dimensions') {
    const target = graph.nodes.find((n) => n.id === 'release-gate')
    if (!target) return 'Release gate removed'
    return (
      <span className="overview-dimensions">
        {(['width', 'height'] as const).map((key) => (
          <DimensionField
            key={key}
            axis={key}
            value={target[key]}
            resize={(value) => update(target.id, { [key]: value })}
          />
        ))}
      </span>
    )
  }
  return node.label
}
