import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import {
  Freeflow,
  Panel,
  Controls,
  Handle,
  MiniMap,
  ControlButton,
  NodeToolbar,
  EdgeText,
  BaseEdge,
  SimpleBezierEdge,
  useNodesStore,
  useEdgesStore,
  useFreeflow,
  type Edge,
  type EdgeProps,
  type Node,
} from './index'
const node: Node = {
  id: 'a',
  position: { x: 50, y: 30 },
  data: { label: 'Card' },
  width: 100,
  height: 64,
}
it('updates interactive state and calls overridden camera controls', () => {
  const zoomIn = vi.fn(),
    zoomOut = vi.fn(),
    fit = vi.fn(),
    lock = vi.fn()
  render(
    <Freeflow defaultNodes={[node]}>
      <Controls
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        onFitView={fit}
        onInteractiveChange={lock}
        orientation="horizontal"
      >
        <ControlButton>Custom</ControlButton>
      </Controls>
    </Freeflow>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
  fireEvent.click(screen.getByRole('button', { name: 'Fit view' }))
  fireEvent.click(screen.getByRole('button', { name: 'Toggle interactivity' }))
  expect(zoomIn).toHaveBeenCalledOnce()
  expect(zoomOut).toHaveBeenCalledOnce()
  expect(fit).toHaveBeenCalledOnce()
  expect(lock).toHaveBeenCalledWith(false)
})
it('uses custom minimap node colors and supports keyboard navigation', () => {
  const click = vi.fn(),
    move = vi.fn()
  render(
    <Freeflow defaultNodes={[node]} onViewportChange={move}>
      <MiniMap
        pannable
        zoomable
        nodeColor={(n) => (n.id === 'a' ? 'purple' : 'blue')}
        nodeStrokeColor="red"
        nodeClassName="mini-node"
        onNodeClick={click}
      />
    </Freeflow>,
  )
  const mini = screen.getByLabelText('Minimap'),
    rect = mini.querySelector('rect')!
  expect(rect.getAttribute('fill')).toBe('purple')
  fireEvent.click(rect)
  expect(click).toHaveBeenCalledOnce()
  move.mockClear()
  fireEvent.keyDown(mini, { key: 'ArrowRight' })
  fireEvent.keyDown(mini, { key: '+' })
  fireEvent.wheel(mini, { deltaY: -20 })
  expect(move).toHaveBeenCalledTimes(3)
})
it('updates connected store subscriptions and renders optional edge markup', () => {
  const renderCount = vi.fn()
  function Probe() {
    const n = useNodesStore((s) => s.nodes.length),
      e = useEdgesStore((s) => s.edges.length),
      api = useFreeflow()
    renderCount(n, e)
    return (
      <Panel>
        <button onClick={() => api.addNodes({ ...node, id: 'new' })}>
          Insert
        </button>
        <button
          onClick={() => api.addEdges({ id: 'an', source: 'a', target: 'new' })}
        >
          Link
        </button>
      </Panel>
    )
  }
  render(
    <Freeflow defaultNodes={[node]}>
      <Probe />
      <svg>
        <EdgeText x={5} y={5} label="Note" labelShowBg={false} />
        <BaseEdge path="M0 0 L5 5" interactionWidth={0} />
        <SimpleBezierEdge sourceX={10} sourceY={10} targetX={20} targetY={60} />
      </svg>
    </Freeflow>,
  )
  fireEvent.click(screen.getByText('Insert'))
  fireEvent.click(screen.getByText('Link'))
  expect(renderCount).toHaveBeenLastCalledWith(2, 1)
  expect(screen.getByText('Note')).toBeInTheDocument()
})
it('shows custom node toolbars on selection', () => {
  render(
    <Freeflow
      defaultNodes={[{ ...node, type: 'special', selected: true }]}
      nodeTypes={{ special: () => <NodeToolbar>Selected actions</NodeToolbar> }}
    />,
  )
  expect(screen.getByText('Selected actions')).toBeInTheDocument()
})

it('selects a node and an edge with the same public ID independently', () => {
  const change = vi.fn()
  const { container } = render(
    <Freeflow
      defaultNodes={[node, { ...node, id: 'b', position: { x: 260, y: 30 } }]}
      defaultEdges={[{ id: 'a', source: 'a', target: 'b' }]}
      onSelectionChange={change}
    />,
  )
  const edge = container.querySelector(
    '.freeflow__edge[data-id="a"] .freeflow__edge-interaction',
  )!
  fireEvent.click(edge)
  expect(change.mock.lastCall?.[0].nodes).toHaveLength(0)
  expect(
    change.mock.lastCall?.[0].edges.map((item: { id: string }) => item.id),
  ).toEqual(['a'])
  const element = container.querySelector('.freeflow__node[data-id="a"]')!
  fireEvent.keyDown(element, { key: 'Enter' })
  expect(
    change.mock.lastCall?.[0].nodes.map((item: { id: string }) => item.id),
  ).toEqual(['a'])
  expect(change.mock.lastCall?.[0].edges).toHaveLength(0)
})

it('leaves the zoom readout to the component supplying the controls', () => {
  render(
    <Freeflow defaultNodes={[node]}>
      <Controls>
        <output aria-label="Zoom level">100%</output>
      </Controls>
    </Freeflow>,
  )
  expect(screen.getAllByLabelText('Zoom level')).toHaveLength(1)
})

it('renders ordinary edge labels with the supplied SVG text and background styles', () => {
  const box = vi.fn(() => ({ x: 10, y: 20, width: 40, height: 12 }))
  const original = Object.getOwnPropertyDescriptor(
    SVGElement.prototype,
    'getBBox',
  )
  Object.defineProperty(SVGElement.prototype, 'getBBox', {
    configurable: true,
    value: box,
  })
  try {
    render(
      <Freeflow
        defaultNodes={[node, { ...node, id: 'b', position: { x: 320, y: 30 } }]}
        defaultEdges={[
          {
            id: 'a-b',
            source: 'a',
            target: 'b',
            label: 'Continue',
            labelStyle: { fill: 'purple' },
            labelBgStyle: { fill: 'orange' },
            labelBgPadding: [6, 3],
            labelBgBorderRadius: 7,
          },
          {
            id: 'b-a',
            source: 'b',
            target: 'a',
            label: 'Return',
            labelShowBg: false,
          },
        ]}
      />,
    )
    const label = screen.getByText('Continue')
    expect(label.tagName).toBe('text')
    expect(label).toHaveStyle({ fill: 'rgb(128, 0, 128)' })
    const background = label.previousElementSibling
    expect(background).toHaveAttribute('width', '52')
    expect(background).toHaveAttribute('height', '18')
    expect(background).toHaveAttribute('rx', '7')
    expect(background).toHaveStyle({ fill: 'rgb(255, 165, 0)' })
    expect(screen.getByText('Return').previousElementSibling).toBeNull()
  } finally {
    if (original)
      Object.defineProperty(SVGElement.prototype, 'getBBox', original)
    else Reflect.deleteProperty(SVGElement.prototype, 'getBBox')
  }
})

it('passes the shared label contract to custom edge components', () => {
  let received: EdgeProps | undefined
  const custom = (props: EdgeProps) => {
    received = props
    return null
  }
  render(
    <Freeflow<Node, Edge>
      defaultNodes={[node, { ...node, id: 'b', position: { x: 320, y: 30 } }]}
      defaultEdges={[
        {
          id: 'custom',
          source: 'a',
          target: 'b',
          type: 'custom',
          label: 'Contract',
          labelStyle: { fill: 'navy' },
          labelShowBg: false,
          labelBgStyle: { fill: 'ivory' },
          labelBgPadding: [8, 4],
          labelBgBorderRadius: 9,
        },
      ]}
      edgeTypes={{ custom }}
    />,
  )
  expect(received).toMatchObject({
    label: 'Contract',
    labelStyle: { fill: 'navy' },
    labelShowBg: false,
    labelBgStyle: { fill: 'ivory' },
    labelBgPadding: [8, 4],
    labelBgBorderRadius: 9,
  })
})

it('disables custom ports while the controls lock the canvas', () => {
  render(
    <Freeflow
      defaultNodes={[{ ...node, type: 'task' }]}
      nodeTypes={{
        task: () => (
          <Handle type="source" position="right" aria-label="Task output" />
        ),
      }}
    >
      <Controls />
    </Freeflow>,
  )
  const port = screen.getByRole('button', { name: 'Task output' })
  const lock = screen.getByRole('button', { name: 'Toggle interactivity' })
  expect(port).toBeEnabled()
  fireEvent.click(lock)
  expect(port).toBeDisabled()
  fireEvent.click(lock)
  expect(port).toBeEnabled()
})
