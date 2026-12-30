import { useEffect, useRef, useState } from 'react'
import Canvas from '../freeflow/canvas/Canvas'
import {
  createNode,
  groupNodes,
  ungroupNodes,
  type FlowNode,
  type Graph,
} from '../freeflow/canvas/model'
import { resizeGroups } from './groupingGeometry'

const colors = {
  group: '#b8c6a5',
  input: '#9570c5',
  process: '#628bc3',
  output: '#629b80',
}

const node = (
  id: string,
  label: string,
  x: number,
  y: number,
  kind = 'process',
): FlowNode => ({
  id,
  label,
  kind,
  x,
  y,
  width: 150,
  height: 72,
  color:
    kind === 'input'
      ? colors.input
      : kind === 'output'
        ? colors.output
        : colors.process,
})

const selectionGraph: Graph = {
  nodes: [
    node('brief', 'Brief', 80, 90, 'input'),
    node('design', 'Design', 320, 70),
    node('build', 'Build', 320, 230),
    node('ship', 'Ship', 590, 150, 'output'),
  ],
  edges: [
    {
      id: 'brief-design',
      source: 'brief',
      target: 'design',
      label: '',
      type: 'bezier',
    },
    {
      id: 'brief-build',
      source: 'brief',
      target: 'build',
      label: '',
      type: 'bezier',
    },
    {
      id: 'design-ship',
      source: 'design',
      target: 'ship',
      label: '',
      type: 'bezier',
    },
    {
      id: 'build-ship',
      source: 'build',
      target: 'ship',
      label: '',
      type: 'bezier',
    },
  ],
}

const dynamicGraph: Graph = {
  nodes: [
    {
      id: 'phase',
      label: 'Delivery phase',
      kind: 'group',
      x: 290,
      y: 80,
      width: 330,
      height: 250,
      color: colors.group,
    },
    { ...node('inside', 'Inside group', 370, 165), parentId: 'phase' },
    node('research', 'Research', 55, 80, 'input'),
    node('publish', 'Publish', 690, 210, 'output'),
  ],
  edges: [],
}

function DemoCanvas({
  graph,
  selection,
  hover,
  onChange,
  onSelect,
  onDragStart,
  onDragStop,
}: {
  graph: Graph
  selection: string[]
  hover?: string | null
  onChange: (graph: Graph) => void
  onSelect: (ids: string[]) => void
  onDragStart?: (node: FlowNode) => void
  onDragStop?: (node: FlowNode) => void
}) {
  const multiSelect = useRef(false)
  useEffect(() => {
    const update = (event: KeyboardEvent) => {
      multiSelect.current = event.shiftKey || event.ctrlKey || event.metaKey
    }
    const reset = () => {
      multiSelect.current = false
    }
    window.addEventListener('keydown', update)
    window.addEventListener('keyup', update)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('keydown', update)
      window.removeEventListener('keyup', update)
      window.removeEventListener('blur', reset)
    }
  }, [])
  return (
    <div
      className="graph-stage grouping-stage"
      onPointerDownCapture={(event) => {
        if (
          event.button !== 0 ||
          !(
            event.shiftKey ||
            event.ctrlKey ||
            event.metaKey ||
            multiSelect.current
          )
        )
          return
        const element = (event.target as Element).closest<HTMLElement>(
          '[data-canvas-node]',
        )
        const id = element?.dataset.canvasNode
        if (!id) return
        event.stopPropagation()
        onSelect([...new Set([...selection, id])])
      }}
    >
      <Canvas
        graph={graph}
        onChange={onChange}
        selection={selection}
        onSelect={onSelect}
        tool="select"
        snap={false}
        showMiniMap={false}
        onNodeDragStart={(_, item) => onDragStart?.(item)}
        onNodeDragStop={(_, item) => onDragStop?.(item)}
        renderNode={(item) =>
          item.kind === 'group' ? (
            <div
              className={`grouping-container${hover === item.id ? ' is-drop-target' : ''}`}
              aria-label={`${item.label}${hover === item.id ? ' drop target' : ''}`}
            >
              <strong>{item.label}</strong>
              <span>
                {graph.nodes.filter((node) => node.parentId === item.id).length}{' '}
                children
              </span>
            </div>
          ) : undefined
        }
      />
    </div>
  )
}

export function SelectionGroupingDemo() {
  const [graph, setGraph] = useState(selectionGraph)
  const [selection, setSelection] = useState<string[]>([])
  const selectedNodes = graph.nodes.filter((item) =>
    selection.includes(item.id),
  )
  const selectedGroup = selectedNodes.find((item) => item.kind === 'group')
  const canGroup =
    selectedNodes.length > 1 &&
    !selectedNodes.some((item) => item.kind === 'group') &&
    selectedNodes.every((item) => item.parentId === selectedNodes[0].parentId)

  const group = () => {
    if (!canGroup) return
    const result = groupNodes(
      graph,
      selectedNodes.map((item) => item.id),
      'Grouped nodes',
      colors.group,
    )
    setGraph(resizeGroups(result.graph))
    setSelection([result.groupId])
  }

  const ungroup = () => {
    if (!selectedGroup) return
    setGraph(resizeGroups(ungroupNodes(graph, selectedGroup.id)))
    setSelection([])
  }

  const addNode = () => {
    const result = createNode(graph, {
      label: `Node ${graph.nodes.length + 1}`,
      kind: 'process',
      x: 100 + graph.nodes.length * 22,
      y: 380,
      width: 150,
      height: 72,
      color: colors.process,
    })
    setGraph(result.graph)
    setSelection([result.node.id])
  }

  return (
    <section
      className="graph-demo grouping-demo"
      aria-label="Group Selected Cards demo"
    >
      <div className="graph-demo__toolbar">
        <p>
          Hold Shift, Ctrl, or Command and click two or more nodes to group
          them.
        </p>
        <button type="button" onClick={addNode}>
          Add node
        </button>
        {canGroup && (
          <button type="button" onClick={group}>
            Group Nodes
          </button>
        )}
        {selectedGroup && (
          <button type="button" onClick={ungroup}>
            Ungroup
          </button>
        )}
        <output>
          {graph.nodes.filter((item) => item.kind === 'group').length} groups
        </output>
      </div>
      <DemoCanvas
        graph={graph}
        selection={selection}
        onChange={setGraph}
        onSelect={setSelection}
        onDragStop={() => setGraph((current) => resizeGroups(current))}
      />
    </section>
  )
}

function containingGroup(graph: Graph, nodeId: string): string | null {
  const item = graph.nodes.find((node) => node.id === nodeId)
  if (!item || item.kind === 'group') return null
  const center = { x: item.x + item.width / 2, y: item.y + item.height / 2 }
  return (
    graph.nodes.find(
      (candidate) =>
        candidate.kind === 'group' &&
        candidate.id !== item.parentId &&
        center.x >= candidate.x &&
        center.x <= candidate.x + candidate.width &&
        center.y >= candidate.y &&
        center.y <= candidate.y + candidate.height,
    )?.id ?? null
  )
}

export function DynamicGroupingDemo() {
  const [graph, setGraph] = useState(dynamicGraph)
  const [selection, setSelection] = useState<string[]>([])
  const [dragged, setDragged] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const latest = useRef(graph)

  const update = (next: Graph) => {
    latest.current = next
    setGraph(next)
    if (dragged) setHover(containingGroup(next, dragged))
  }

  const finish = (item: FlowNode) => {
    const next = resizeGroups(latest.current)
    latest.current = next
    setGraph(next)
    setHover(null)
    setDragged(null)
    setSelection([item.id])
  }

  const addNode = () => {
    const result = createNode(graph, {
      label: `Loose node ${graph.nodes.length + 1}`,
      kind: 'process',
      x: 80,
      y: 365,
      width: 150,
      height: 72,
      color: colors.process,
    })
    update(result.graph)
    setSelection([result.node.id])
  }

  const addGroup = () => {
    const result = createNode(graph, {
      label: `Group ${graph.nodes.filter((item) => item.kind === 'group').length + 1}`,
      kind: 'group',
      x: 520,
      y: 350,
      width: 250,
      height: 175,
      color: colors.group,
    })
    update(result.graph)
    setSelection([result.node.id])
  }

  const selected = graph.nodes.find((item) => item.id === selection[0])

  return (
    <section
      className="graph-demo grouping-demo"
      aria-label="Nested Group Drop demo"
    >
      <div className="graph-demo__toolbar">
        <p>
          Drag a node over a highlighted group to attach it. Drag a child
          outside every group to detach it.
        </p>
        <button type="button" onClick={addNode}>
          Add node
        </button>
        <button type="button" onClick={addGroup}>
          Add group
        </button>
        <output>
          {selected?.parentId
            ? `${selected.label} is inside ${graph.nodes.find((item) => item.id === selected.parentId)?.label}`
            : selected
              ? `${selected.label} is top-level`
              : 'Select a node'}
        </output>
      </div>
      <DemoCanvas
        graph={graph}
        selection={selection}
        hover={hover}
        onChange={update}
        onSelect={setSelection}
        onDragStart={(item) => {
          setDragged(item.id)
          setSelection([item.id])
        }}
        onDragStop={finish}
      />
    </section>
  )
}
