import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as flow from './index'
import { createFlowStore } from './store'
import { createInstance } from './instance'
const a: flow.Node = {
  id: 'a',
  position: { x: 10, y: 15 },
  width: 100,
  height: 40,
  data: { label: 'Alpha' },
}
const b: flow.Node = {
  id: 'b',
  position: { x: 210, y: 15 },
  width: 100,
  height: 40,
  data: { label: 'Beta' },
}
const edge: flow.Edge = { id: 'ab', source: 'a', target: 'b' }
describe('public graph API', () => {
  it('exposes the Freeflow canvas, provider and hooks from the package entry point', () => {
    expect(flow).toMatchObject({
      Freeflow: expect.anything(),
      FreeflowProvider: expect.any(Function),
      useFreeflow: expect.any(Function),
      useFreeflowStoreApi: expect.any(Function),
    })
  })

  it('changes and queries nodes and connections', () => {
    expect(flow.isNode(a)).toBe(true)
    expect(flow.isEdge(edge)).toBe(true)
    expect(flow.getIncomers(b, [a, b], [edge])).toEqual([a])
    expect(flow.getOutgoers(a, [a, b], [edge])).toEqual([b])
    expect(flow.getConnectedEdges([a], [edge])).toEqual([edge])
    const generated = flow.addEdge({ source: 'b', target: 'a' }, [edge])
    expect(generated).toHaveLength(2)
    expect(flow.addEdge(edge, generated)).toBe(generated)
    expect(flow.addEdge({ source: '', target: 'a' }, generated)).toBe(generated)
    expect(
      flow.reconnectEdge(edge, { source: 'b', target: 'b' }, [edge], {
        shouldReplaceId: false,
      })[0],
    ).toMatchObject({ id: 'ab', source: 'b' })
    const result = new flow.NodeChangeset([
      { type: 'add', item: b, index: 0 },
      { type: 'select', id: 'a', selected: true },
      { type: 'position', id: 'a', position: { x: 2, y: 3 }, dragging: true },
      {
        type: 'dimensions',
        id: 'a',
        setAttributes: true,
        dimensions: { width: 10, height: 20 },
        resizing: false,
      },
      { type: 'replace', id: 'b', item: { ...b, data: {} } },
    ]).applyTo([a])
    expect(result[0].id).toBe('b')
    expect(result[1]).toMatchObject({
      selected: true,
      width: 10,
      height: 20,
      dragging: true,
      position: { x: 2, y: 3 },
    })
    expect(
      new flow.NodeChangeset([{ type: 'remove', id: 'b' }]).applyTo(result),
    ).toHaveLength(1)
    expect(
      new flow.EdgeChangeset([
        { type: 'add', item: edge },
        { type: 'select', id: 'ab', selected: true },
        { type: 'replace', id: 'ab', item: edge },
        { type: 'remove', id: 'ab' },
      ]).applyTo([]),
    ).toEqual([])
  })
  it('computes bounds, viewport and edge geometry for every handle side', () => {
    const bounds = flow.getNodesBounds([a, b])
    expect(bounds).toEqual({ x: 10, y: 15, width: 300, height: 40 })
    expect(flow.getNodesBounds([]).width).toBe(0)
    expect(flow.getViewportForBounds(bounds, 600, 400, 0.5, 4, 0).zoom).toBe(2)
    for (const sourcePosition of Object.values(flow.Position))
      for (const targetPosition of Object.values(flow.Position)) {
        const p = {
          sourceX: 10,
          sourceY: 20,
          targetX: 140,
          targetY: 220,
          sourcePosition,
          targetPosition,
        }
        for (const fn of [
          flow.getBezierPath,
          flow.getStraightPath,
          flow.getSmoothStepPath,
          flow.getSimpleBezierPath,
        ]) {
          const [path, ...coordinates] = fn(p)
          expect(path).toMatch(/140[ ,]+220$/)
          expect(coordinates.every(Number.isFinite)).toBe(true)
        }
      }
  })
  it('edits through stable state-hook callbacks', () => {
    const node = renderHook(() => flow.useNodesState([a]))
    const edgeHook = renderHook(() => flow.useEdgesState([edge]))
    act(() => {
      node.result.current[2](new flow.NodeChangeset([{ type: 'add', item: b }]))
      edgeHook.result.current[2](
        new flow.EdgeChangeset([{ type: 'remove', id: 'ab' }]),
      )
    })
    expect(node.result.current[0]).toHaveLength(2)
    expect(edgeHook.result.current[0]).toHaveLength(0)
  })
  it('supports imperative graph and camera operations', async () => {
    const store = createFlowStore({
      nodes: [a],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
    })
    const api = createInstance(store)
    expect(await api.fitView()).toBe(false)
    expect(await api.zoomIn()).toBe(false)
    store.camera = {
      getViewport: () => store.getState().viewport,
      setViewport: (vp) => store.setState({ viewport: vp }),
      fitView: vi.fn(),
    }
    api.addNodes(b)
    api.addEdges(edge)
    api.updateNodeData('a', { value: 42 })
    api.updateEdgeData('ab', { value: 1 })
    expect(api.getNode('a')?.data.value).toBe(42)
    expect(api.getEdge('ab')?.data?.value).toBe(1)
    await api.setViewport({ x: 5, y: 10, zoom: 2 })
    expect(api.flowToScreenPosition({ x: 1, y: 1 })).toEqual({ x: 7, y: 12 })
    expect(api.screenToFlowPosition({ x: 7, y: 12 })).toEqual({ x: 1, y: 1 })
    await api.zoomIn()
    await api.zoomOut()
    await api.zoomTo(2)
    await api.setCenter(10, 20)
    await api.fitBounds(flow.getNodesBounds([a, b]))
    expect(await api.fitView()).toBe(true)
    const removed = await api.deleteElements({ nodes: [a] })
    expect(removed.deletedEdges).toHaveLength(1)
    expect(api.toObject().nodes).toHaveLength(1)
  })
  it('renders custom nodes, controlled selection callbacks and optional controls', () => {
    const onNodesChange = vi.fn(),
      onInit = vi.fn()
    render(
      <div style={{ height: 500 }}>
        <flow.Freeflow
          nodes={[{ ...a, type: 'custom' }, b]}
          edges={[edge]}
          onInit={onInit}
          onNodesChange={onNodesChange}
          nodeTypes={{
            custom: ({ data }) => <b>Custom {String(data.label)}</b>,
          }}
        >
          <flow.Background />
          <flow.Controls />
          <flow.MiniMap />
        </flow.Freeflow>
      </div>,
    )
    expect(onInit).toHaveBeenCalled()
    fireEvent.pointerDown(screen.getByText('Custom Alpha'), {
      button: 0,
      pointerId: 1,
      clientX: 1,
      clientY: 1,
    })
    expect(onNodesChange.mock.calls.at(-1)?.[0].toArray()).toEqual([
      { type: 'select', id: 'a', selected: true },
    ])
    expect(screen.getByLabelText('Minimap')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  })

  it('reveals default ports when the last connection is removed', () => {
    const view = (edges: flow.Edge[]) => (
      <flow.Freeflow nodes={[a, b]} edges={edges} />
    )
    const { rerender } = render(view([edge, { ...edge, id: 'second' }]))
    const output = screen.getByRole('button', { name: 'Connect from Alpha' })
    const input = screen.getByRole('button', { name: 'Connect to Beta' })
    expect(input).toHaveAttribute('data-connected', 'true')
    expect(output).toHaveAttribute('data-connected', 'true')
    rerender(view([edge]))
    expect(output).toHaveAttribute('data-connected', 'true')
    rerender(view([]))
    expect(input).toHaveAttribute('data-connected', 'false')
    expect(output).toHaveAttribute('data-connected', 'false')
  })

  it('connects named handles and passes handle geometry to custom edges', () => {
    const onConnect = vi.fn()
    const CustomEdge = vi.fn((props: flow.EdgeProps) => (
      <flow.BaseEdge
        path={`M ${props.sourceX},${props.sourceY} L ${props.targetX},${props.targetY}`}
        style={props.style}
      />
    ))
    function MultiHandleNode({ id }: flow.NodeProps) {
      return (
        <div>
          {id}
          <flow.Handle
            id="top-output"
            type="source"
            position={flow.Position.Right}
            style={{ top: '25%' }}
            aria-label={`${id} top output`}
          />
          <flow.Handle
            id="bottom-output"
            type="source"
            position={flow.Position.Right}
            style={{ top: '75%' }}
            aria-label={`${id} bottom output`}
          />
          <flow.Handle
            id="input"
            type="target"
            position={flow.Position.Left}
            aria-label={`${id} input`}
          />
          <flow.NodeToolbar isVisible>
            <span>Tools for {id}</span>
          </flow.NodeToolbar>
          <flow.NodeResizer isVisible aria-label={`Resize ${id}`} />
        </div>
      )
    }
    render(
      <div style={{ height: 500 }}>
        <flow.Freeflow
          nodes={[
            { ...a, type: 'multi' },
            { ...b, type: 'multi' },
          ]}
          edges={[
            {
              ...edge,
              type: 'custom',
              sourceHandle: 'top-output',
              targetHandle: 'input',
            },
          ]}
          defaultEdgeOptions={{ animated: true, style: { stroke: 'red' } }}
          nodeTypes={{ multi: MultiHandleNode }}
          edgeTypes={{ custom: CustomEdge }}
          onConnect={onConnect}
        />
      </div>,
    )
    expect(
      screen.getByRole('button', { name: 'a top output' }),
    ).toHaveAttribute('data-connected', 'true')
    expect(screen.getByRole('button', { name: 'b input' })).toHaveAttribute(
      'data-connected',
      'true',
    )
    const source = screen.getByRole('button', { name: 'a bottom output' })
    expect(source).toHaveAttribute('data-connected', 'false')
    const target = screen.getByRole('button', { name: 'b input' })
    const original = Object.getOwnPropertyDescriptor(
      document,
      'elementFromPoint',
    )
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: () => target,
    })
    fireEvent.pointerDown(source, {
      button: 0,
      pointerId: 7,
      clientX: 100,
      clientY: 100,
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerMove(surface, {
      pointerId: 7,
      clientX: 220,
      clientY: 120,
    })
    fireEvent.pointerUp(surface, { pointerId: 7, clientX: 220, clientY: 120 })
    if (original) Object.defineProperty(document, 'elementFromPoint', original)
    else Reflect.deleteProperty(document, 'elementFromPoint')
    expect(onConnect).toHaveBeenCalledWith({
      source: 'a',
      target: 'b',
      sourceHandle: 'bottom-output',
      targetHandle: 'input',
    })
    expect(CustomEdge).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'ab',
        sourcePosition: flow.Position.Right,
        targetPosition: flow.Position.Left,
        animated: true,
        style: { stroke: 'red' },
      }),
      undefined,
    )
    expect(screen.getByText('Tools for a')).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: /Resize node from/ }),
    ).toHaveLength(16)
  })
})
it('changes a parent without moving the node in screen space and supports replacing node data', () => {
  const store = createFlowStore({
      nodes: [a, b],
      edges: [edge],
      viewport: { x: 0, y: 0, zoom: 1 },
    }),
    api = createInstance(store)
  api.changeParent(b.id, a.id)
  expect(api.getNode(b.id)).toMatchObject({
    parentId: a.id,
    position: { x: 200, y: 0 },
  })
  expect(() => api.changeParent(a.id, b.id)).toThrow('cycle')
  api.updateNodeData('b', () => ({ newKey: 10 }), { replace: true })
  expect(api.getNode('b')?.data).toEqual({ newKey: 10 })
  api.updateEdgeData('ab', () => ({ value: 2 }), { replace: true })
  expect(api.getEdge('ab')?.data).toEqual({ value: 2 })
  api.changeParent(b.id, null)
  expect(api.getNode(b.id)?.position).toEqual(b.position)
  expect(
    api.screenToFlowPosition(
      { x: 42, y: 17 },
      { snapToGrid: true, snapGrid: [10, 5] },
    ),
  ).toEqual({ x: 40, y: 15 })
})

it('filters deletion through onBeforeDelete and reports removed elements', async () => {
  const onNodesChange = vi.fn()
  const onEdgesChange = vi.fn()
  const onNodesDelete = vi.fn()
  const onEdgesDelete = vi.fn()
  const onDelete = vi.fn()
  const onBeforeDelete = vi.fn(async () => ({ nodes: [a], edges: [] }))
  render(
    <div style={{ height: 400 }}>
      <flow.Freeflow
        nodes={[
          { ...a, selected: true },
          { ...b, selected: true },
        ]}
        edges={[edge]}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onBeforeDelete={onBeforeDelete}
        onNodesDelete={onNodesDelete}
        onEdgesDelete={onEdgesDelete}
        onDelete={onDelete}
      />
    </div>,
  )
  fireEvent.keyDown(
    screen.getByRole('button', { name: 'Canvas interaction surface' }),
    { key: 'Backspace' },
  )
  await waitFor(() => expect(onNodesDelete).toHaveBeenCalled())
  expect(onNodesDelete).toHaveBeenCalledWith([
    expect.objectContaining({ id: 'a' }),
  ])
  expect(onBeforeDelete).toHaveBeenCalledWith({
    nodes: [
      expect.objectContaining({ id: 'a' }),
      expect.objectContaining({ id: 'b' }),
    ],
    edges: [],
  })
  expect(onEdgesDelete).toHaveBeenCalledWith([edge])
  expect(onDelete).toHaveBeenCalledWith({
    nodes: [expect.objectContaining({ id: 'a' })],
    edges: [edge],
  })
  expect(
    onNodesChange.mock.calls.flatMap(([changes]) => changes.toArray()),
  ).toContainEqual({ id: 'a', type: 'remove' })
  expect(
    onEdgesChange.mock.calls.flatMap(([changes]) => changes.toArray()),
  ).toContainEqual({ id: 'ab', type: 'remove' })
})

it('connects target-to-source handles in loose connection mode', () => {
  const onConnect = vi.fn()
  const ConnectionLine = vi.fn(() => <text>Custom connection preview</text>)
  function LooseNode({ id }: flow.NodeProps) {
    return (
      <>
        <flow.Handle
          id="in"
          type="target"
          position={flow.Position.Top}
          aria-label={`${id} loose target`}
        />
        <flow.Handle
          id="out"
          type="source"
          position={flow.Position.Bottom}
          aria-label={`${id} loose source`}
        />
      </>
    )
  }
  render(
    <div style={{ height: 400 }}>
      <flow.Freeflow
        nodes={[
          { ...a, type: 'loose' },
          { ...b, type: 'loose' },
        ]}
        edges={[]}
        nodeTypes={{ loose: LooseNode }}
        connectionMode="loose"
        connectionLineType="straight"
        connectionLineComponent={ConnectionLine}
        onConnect={onConnect}
      />
    </div>,
  )
  const from = screen.getByRole('button', { name: 'a loose target' })
  const to = screen.getByRole('button', { name: 'b loose source' })
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint')
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => to,
  })
  fireEvent.pointerDown(from, {
    pointerId: 12,
    button: 0,
    clientX: 20,
    clientY: 20,
  })
  const surface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  fireEvent.pointerMove(surface, { pointerId: 12, clientX: 200, clientY: 100 })
  expect(ConnectionLine).toHaveBeenCalledWith(
    expect.objectContaining({
      connectionLineType: 'straight',
      fromNode: expect.objectContaining({ id: 'a' }),
    }),
    undefined,
  )
  fireEvent.pointerUp(surface, { pointerId: 12, clientX: 200, clientY: 100 })
  if (original) Object.defineProperty(document, 'elementFromPoint', original)
  else Reflect.deleteProperty(document, 'elementFromPoint')
  expect(onConnect).toHaveBeenCalledWith({
    source: 'b',
    target: 'a',
    sourceHandle: 'out',
    targetHandle: 'in',
  })
})

it('resizes from an anchored directional control with lifecycle callbacks', () => {
  const onNodesChange = vi.fn()
  const onResizeStart = vi.fn()
  const onResize = vi.fn()
  const onResizeEnd = vi.fn()
  function Resizable() {
    return (
      <flow.NodeResizeControl
        position="top-left"
        minWidth={50}
        minHeight={20}
        onResizeStart={onResizeStart}
        onResize={onResize}
        onResizeEnd={onResizeEnd}
        aria-label="Northwest resize"
      />
    )
  }
  render(
    <div style={{ height: 400 }}>
      <flow.Freeflow
        nodes={[{ ...a, type: 'resize' }]}
        edges={[]}
        nodeTypes={{ resize: Resizable }}
        onNodesChange={onNodesChange}
      />
    </div>,
  )
  const control = screen.getByRole('button', { name: 'Northwest resize' })
  const surface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  fireEvent.pointerDown(control, {
    pointerId: 20,
    button: 0,
    clientX: 10,
    clientY: 15,
  })
  fireEvent.pointerMove(surface, { pointerId: 20, clientX: 20, clientY: 25 })
  fireEvent.pointerUp(surface, { pointerId: 20, clientX: 20, clientY: 25 })
  expect(onResizeStart).toHaveBeenCalled()
  expect(onResize).toHaveBeenCalledWith(expect.anything(), {
    x: 20,
    y: 25,
    width: 90,
    height: 30,
  })
  expect(onResizeEnd).toHaveBeenCalledWith(expect.anything(), {
    x: 20,
    y: 25,
    width: 90,
    height: 30,
  })
  const changes = onNodesChange.mock.calls.at(-1)?.[0].toArray()
  expect(changes).toEqual([
    { type: 'position', id: 'a', position: { x: 20, y: 25 } },
    {
      type: 'dimensions',
      id: 'a',
      dimensions: { width: 90, height: 30 },
      setAttributes: true,
    },
  ])
})

it('allows custom node controls to receive real clicks above the node drag surface', () => {
  const onAction = vi.fn()
  function InteractiveNode() {
    return (
      <div>
        <button type="button" onClick={onAction}>
          Toggle branch
        </button>
        <input aria-label="Node value" defaultValue="editable" />
      </div>
    )
  }
  render(
    <div style={{ height: 300 }}>
      <flow.Freeflow
        nodes={[{ ...a, type: 'interactive' }]}
        edges={[]}
        nodeTypes={{ interactive: InteractiveNode }}
      />
    </div>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Toggle branch' }))
  expect(onAction).toHaveBeenCalledOnce()
  expect(screen.getByRole('textbox', { name: 'Node value' })).toHaveValue(
    'editable',
  )
})

it('exercises uncontrolled renderer geometry, keyboard, events, and command branches', async () => {
  const callbacks = {
    onError: vi.fn(),
    onNodeMouseEnter: vi.fn(),
    onNodeMouseMove: vi.fn(),
    onNodeMouseLeave: vi.fn(),
    onEdgeMouseEnter: vi.fn(),
    onEdgeMouseMove: vi.fn(),
    onEdgeMouseLeave: vi.fn(),
    onNodesChange: vi.fn(),
    onEdgesChange: vi.fn(),
    onMove: vi.fn(),
    onBeforeDelete: vi.fn(async (items) => items),
    onDelete: vi.fn(),
    onNodesDelete: vi.fn(),
    onEdgesDelete: vi.fn(),
  }
  let instance: flow.FreeflowInstance | undefined
  const nodes: flow.Node[] = [
    {
      id: 'a',
      position: { x: 10, y: 15 },
      data: { label: 'Alpha' },
      type: 'group',
      selected: true,
      style: { width: 110, height: 55 },
    },
    {
      id: 'child',
      type: 'input',
      parentId: 'a',
      position: { x: 20, y: 30 },
      data: { label: 'Child' },
      origin: [0.5, 0.5],
      initialWidth: 120,
      initialHeight: 50,
      focusable: false,
    },
    {
      id: 'output',
      type: 'output',
      position: { x: 380, y: 80 },
      data: { label: 'Output' },
      measured: { width: 130, height: 60 },
      ariaLabel: 'Output aria',
    },
    {
      id: 'mystery',
      type: 'missing-type',
      position: { x: 200, y: 180 },
      data: {},
      sourcePosition: flow.Position.Left,
      targetPosition: flow.Position.Right,
    },
    { ...b, id: 'hidden', hidden: true, position: { x: 0, y: 0 } },
  ]
  const edges: flow.Edge[] = [
    { id: 'straight', source: 'child', target: 'output', type: 'straight' },
    {
      id: 'step',
      source: 'output',
      target: 'mystery',
      type: 'step',
      selected: true,
    },
    { id: 'smooth', source: 'mystery', target: 'child', type: 'smoothstep' },
    {
      id: 'simple',
      source: 'child',
      target: 'mystery',
      type: 'simplebezier',
      focusable: false,
      ariaLabel: 'Simple edge',
    },
    { id: 'hidden-edge', source: 'hidden', target: 'child', hidden: true },
    { id: 'invalid', source: 'missing', target: 'child' },
  ]
  const { container } = render(
    <flow.Freeflow
      width={600}
      height={400}
      defaultNodes={nodes}
      defaultEdges={edges}
      nodeOrigin={[0.25, 0.25]}
      defaultEdgeOptions={{ animated: true, interactionWidth: 24 }}
      fitView
      fitViewOptions={{ padding: 0.2 }}
      debug
      zIndexMode="auto"
      elevateEdgesOnSelect
      elevateNodesOnSelect
      onInit={(value) => {
        instance = value
      }}
      {...callbacks}
    />,
  )
  await waitFor(() => expect(instance).toBeDefined())
  expect(callbacks.onError).toHaveBeenCalledWith(
    '008',
    expect.stringContaining('invalid'),
  )
  expect(callbacks.onError).toHaveBeenCalledWith(
    '003',
    expect.stringContaining('missing-type'),
  )
  const node = container.querySelector<HTMLElement>('[data-id="child"]')!
  fireEvent.mouseEnter(node)
  fireEvent.mouseMove(node)
  fireEvent.mouseLeave(node)
  fireEvent.keyDown(node, { key: 'Enter' })
  fireEvent.keyDown(node, { key: ' ' })
  fireEvent.keyDown(node, { key: 'Escape' })
  fireEvent.keyDown(node, { key: 'ArrowRight', shiftKey: true })
  fireEvent.keyDown(node, { key: 'ArrowUp' })
  fireEvent.keyDown(node, { key: 'ArrowLeft' })
  fireEvent.keyDown(node, { key: 'ArrowDown' })
  expect(callbacks.onNodeMouseEnter).toHaveBeenCalled()
  expect(callbacks.onNodeMouseMove).toHaveBeenCalled()
  expect(callbacks.onNodeMouseLeave).toHaveBeenCalled()

  const edgeElement = container.querySelector<SVGGElement>('[data-id="step"]')!
  fireEvent.mouseEnter(edgeElement)
  fireEvent.mouseMove(edgeElement)
  fireEvent.mouseLeave(edgeElement)
  fireEvent.keyDown(edgeElement, { key: 'Enter' })
  fireEvent.keyDown(edgeElement, { key: ' ' })
  expect(callbacks.onEdgeMouseEnter).toHaveBeenCalled()
  expect(callbacks.onEdgeMouseMove).toHaveBeenCalled()
  expect(callbacks.onEdgeMouseLeave).toHaveBeenCalled()

  act(() => {
    instance!.setNodes(nodes)
    instance!.setNodes((current) => [
      ...current.filter((item) => item.id !== 'mystery'),
      { ...b, id: 'added', position: { x: 500, y: 220 } },
    ])
    instance!.setEdges(edges)
    instance!.setEdges((current) => [
      ...current.filter((item) => item.id !== 'smooth'),
      { id: 'added-edge', source: 'child', target: 'added' },
    ])
    void instance!.setViewport({ x: 5, y: 7, zoom: 1.2 })
  })
  await waitFor(() => expect(callbacks.onNodesChange).toHaveBeenCalled())
  expect(callbacks.onEdgesChange).toHaveBeenCalled()
  expect(callbacks.onMove).toHaveBeenCalled()
  await act(async () => {
    await instance!.deleteElements({ nodes: [{ id: 'added' }] })
  })
  expect(callbacks.onBeforeDelete).toHaveBeenCalled()
  expect(callbacks.onDelete).toHaveBeenCalled()
})

it('forwards pointer, selection, connection, reconnect, and pane lifecycles', () => {
  const callbacks = {
    onNodeClick: vi.fn(),
    onNodeDoubleClick: vi.fn(),
    onNodeContextMenu: vi.fn(),
    onEdgeClick: vi.fn(),
    onEdgeDoubleClick: vi.fn(),
    onEdgeContextMenu: vi.fn(),
    onNodeDragStart: vi.fn(),
    onNodeDrag: vi.fn(),
    onNodeDragStop: vi.fn(),
    onConnectStart: vi.fn(),
    onConnectEnd: vi.fn(),
    onClickConnectStart: vi.fn(),
    onClickConnectEnd: vi.fn(),
    onReconnectStart: vi.fn(),
    onReconnectEnd: vi.fn(),
    onReconnect: vi.fn(),
    onConnect: vi.fn(),
    onSelectionStart: vi.fn(),
    onSelectionEnd: vi.fn(),
    onSelectionDragStart: vi.fn(),
    onSelectionDrag: vi.fn(),
    onSelectionDragStop: vi.fn(),
    onSelectionContextMenu: vi.fn(),
    onPaneClick: vi.fn(),
    onPaneContextMenu: vi.fn(),
    onPaneScroll: vi.fn(),
    onPaneMouseEnter: vi.fn(),
    onPaneMouseMove: vi.fn(),
    onPaneMouseLeave: vi.fn(),
  }
  const c: flow.Node = {
    ...b,
    id: 'c',
    position: { x: 410, y: 180 },
    data: { label: 'Gamma' },
  }
  const { container } = render(
    <div style={{ height: 500 }}>
      <flow.Freeflow
        nodes={[{ ...a, selected: true }, b, c]}
        edges={[{ ...edge, selected: true }]}
        selectionOnDrag
        onNodesChange={vi.fn()}
        onEdgesChange={vi.fn()}
        {...callbacks}
      />
    </div>,
  )
  const body = screen.getByRole('button', { name: 'Select Alpha node' })
  const surface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  fireEvent.click(body)
  fireEvent.dblClick(body)
  fireEvent.contextMenu(body)
  fireEvent.pointerDown(body, {
    pointerId: 90,
    button: 0,
    clientX: 10,
    clientY: 15,
  })
  fireEvent.pointerMove(surface, { pointerId: 90, clientX: 40, clientY: 45 })
  fireEvent.pointerMove(surface, { pointerId: 90, clientX: 55, clientY: 55 })
  fireEvent.pointerUp(surface, { pointerId: 90, clientX: 55, clientY: 55 })
  expect(callbacks.onNodeClick).toHaveBeenCalled()
  expect(callbacks.onNodeDoubleClick).toHaveBeenCalled()
  expect(callbacks.onNodeContextMenu).toHaveBeenCalled()
  expect(callbacks.onNodeDragStart).toHaveBeenCalled()
  expect(callbacks.onNodeDrag).toHaveBeenCalled()
  expect(callbacks.onNodeDragStop).toHaveBeenCalled()

  const edgeHit = container.querySelector('.flow-edge__hit')!
  fireEvent.click(edgeHit)
  fireEvent.dblClick(edgeHit)
  fireEvent.contextMenu(edgeHit)
  expect(callbacks.onEdgeClick).toHaveBeenCalled()
  expect(callbacks.onEdgeDoubleClick).toHaveBeenCalled()
  expect(callbacks.onEdgeContextMenu).toHaveBeenCalled()

  fireEvent.mouseEnter(surface)
  fireEvent.mouseMove(surface)
  fireEvent.mouseLeave(surface)
  fireEvent.wheel(surface, { deltaY: 2 })
  fireEvent.click(surface)
  fireEvent.contextMenu(surface)
  expect(callbacks.onPaneMouseEnter).toHaveBeenCalled()
  expect(callbacks.onPaneMouseMove).toHaveBeenCalled()
  expect(callbacks.onPaneMouseLeave).toHaveBeenCalled()
  expect(callbacks.onPaneScroll).toHaveBeenCalled()
  expect(callbacks.onPaneClick).toHaveBeenCalled()

  fireEvent.pointerDown(surface, {
    pointerId: 91,
    button: 0,
    clientX: 0,
    clientY: 0,
  })
  fireEvent.pointerMove(surface, { pointerId: 91, clientX: 600, clientY: 400 })
  fireEvent.pointerUp(surface, { pointerId: 91, clientX: 600, clientY: 400 })
  fireEvent.contextMenu(surface)
  expect(callbacks.onSelectionStart).toHaveBeenCalled()
  expect(callbacks.onSelectionDrag).toHaveBeenCalled()
  expect(callbacks.onSelectionEnd).toHaveBeenCalled()
  expect(callbacks.onSelectionContextMenu).toHaveBeenCalled()

  const target = screen.getByRole('button', { name: 'Connect to Gamma' })
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint')
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => target,
  })
  fireEvent.pointerDown(
    screen.getByRole('button', { name: 'Connect from Alpha' }),
    {
      pointerId: 92,
      button: 0,
      clientX: 110,
      clientY: 35,
    },
  )
  fireEvent.pointerMove(surface, { pointerId: 92, clientX: 410, clientY: 200 })
  fireEvent.pointerUp(surface, { pointerId: 92, clientX: 410, clientY: 200 })
  expect(callbacks.onConnectStart).toHaveBeenCalled()
  expect(callbacks.onConnectEnd).toHaveBeenCalled()
  expect(callbacks.onConnect).toHaveBeenCalled()

  const endpoint = container.querySelectorAll('.flow-edge__endpoint')[1]
  fireEvent.pointerDown(endpoint, {
    pointerId: 93,
    button: 0,
    clientX: 210,
    clientY: 35,
  })
  fireEvent.pointerMove(surface, { pointerId: 93, clientX: 410, clientY: 200 })
  fireEvent.pointerUp(surface, { pointerId: 93, clientX: 410, clientY: 200 })
  if (original) Object.defineProperty(document, 'elementFromPoint', original)
  else Reflect.deleteProperty(document, 'elementFromPoint')
  expect(callbacks.onReconnectStart).toHaveBeenCalled()
  expect(callbacks.onReconnectEnd).toHaveBeenCalled()
  expect(callbacks.onReconnect).toHaveBeenCalled()
})

it('publishes live connection targets and the configured public option actions', () => {
  function Probe() {
    const connection = flow.useConnection()
    const options = flow.useOptionsStore()
    return (
      <output
        aria-label="store probe"
        data-connection={JSON.stringify({
          inProgress: connection.inProgress,
          isValid: connection.isValid,
          fromNode: connection.fromNode?.id ?? null,
          toNode: connection.toNode?.id ?? null,
          fromHandle: connection.fromHandle?.type ?? null,
          toHandle: connection.toHandle?.type ?? null,
          fromPosition: connection.fromPosition,
          toPosition: connection.toPosition,
          pointer: connection.pointer,
        })}
        data-options={JSON.stringify({
          nodesFocusable: options.nodesFocusable,
          edgesFocusable: options.edgesFocusable,
          edgesReconnectable: options.edgesReconnectable,
          autoPanOnConnect: options.autoPanOnConnect,
          autoPanOnNodeDrag: options.autoPanOnNodeDrag,
          autoPanSpeed: options.autoPanSpeed,
          connectionRadius: options.connectionRadius,
          nodeDragThreshold: options.nodeDragThreshold,
          connectionDragThreshold: options.connectionDragThreshold,
          connectOnClick: options.connectOnClick,
          noPanClassName: options.noPanClassName,
          animated: options.defaultEdgeOptions?.animated,
          actions: [
            'setNodes',
            'setEdges',
            'setDefaultNodesAndEdges',
            'updateNodeInternals',
            'updateNodePositions',
            'resetSelectedElements',
            'unselectNodesAndEdges',
            'addSelectedNodes',
            'addSelectedEdges',
            'setMinZoom',
            'setMaxZoom',
            'setTranslateExtent',
            'setNodeExtent',
            'cancelConnection',
            'updateConnection',
            'updateConnectionClickStart',
            'reset',
            'emitNodeChanges',
            'emitEdgeChanges',
            'panBy',
            'setCenter',
          ].filter(
            (name) =>
              typeof options[name as keyof typeof options] === 'function',
          ),
        })}
      />
    )
  }
  const isValidConnection = vi.fn(
    (connection: flow.Connection) => connection.target === 'b',
  )
  render(
    <div style={{ height: 300 }}>
      <flow.Freeflow
        nodes={[a, b]}
        edges={[] as flow.Edge[]}
        nodesFocusable={false}
        edgesFocusable={false}
        edgesReconnectable={false}
        autoPanOnConnect={false}
        autoPanOnNodeDrag={false}
        autoPanSpeed={9}
        connectionRadius={33}
        nodeDragThreshold={4}
        connectionDragThreshold={3}
        connectOnClick={false}
        noPanClassName="no-pan-here"
        defaultEdgeOptions={{ animated: true }}
        isValidConnection={isValidConnection}
      >
        <Probe />
      </flow.Freeflow>
    </div>,
  )
  const probe = screen.getByRole('status', { name: 'store probe' })
  expect(JSON.parse(probe.dataset.options!)).toEqual({
    nodesFocusable: false,
    edgesFocusable: false,
    edgesReconnectable: false,
    autoPanOnConnect: false,
    autoPanOnNodeDrag: false,
    autoPanSpeed: 9,
    connectionRadius: 33,
    nodeDragThreshold: 4,
    connectionDragThreshold: 3,
    connectOnClick: false,
    noPanClassName: 'no-pan-here',
    animated: true,
    actions: [
      'setNodes',
      'setEdges',
      'setDefaultNodesAndEdges',
      'updateNodeInternals',
      'updateNodePositions',
      'resetSelectedElements',
      'unselectNodesAndEdges',
      'addSelectedNodes',
      'addSelectedEdges',
      'setMinZoom',
      'setMaxZoom',
      'setTranslateExtent',
      'setNodeExtent',
      'cancelConnection',
      'updateConnection',
      'updateConnectionClickStart',
      'reset',
      'emitNodeChanges',
      'emitEdgeChanges',
      'panBy',
      'setCenter',
    ],
  })
  const target = screen.getByRole('button', { name: 'Connect to Beta' })
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint')
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => target,
  })
  fireEvent.pointerDown(
    screen.getByRole('button', { name: 'Connect from Alpha' }),
    { pointerId: 121, button: 0, clientX: 110, clientY: 35 },
  )
  fireEvent.pointerMove(
    screen.getByRole('button', { name: 'Canvas interaction surface' }),
    { pointerId: 121, clientX: 210, clientY: 35 },
  )
  expect(JSON.parse(probe.dataset.connection!)).toMatchObject({
    inProgress: true,
    isValid: true,
    fromNode: 'a',
    toNode: 'b',
    fromHandle: 'source',
    toHandle: 'target',
  })
  expect(isValidConnection).toHaveBeenCalledWith({
    source: 'a',
    target: 'b',
    sourceHandle: null,
    targetHandle: null,
  })
  if (original) Object.defineProperty(document, 'elementFromPoint', original)
  else Reflect.deleteProperty(document, 'elementFromPoint')
})

it('keeps resize aspect ratio and honors shouldResize vetoes', () => {
  const onNodesChange = vi.fn()
  const onResize = vi.fn()
  const shouldResize = vi.fn(() => true)
  function AspectNode() {
    return (
      <flow.NodeResizeControl
        position="bottom-right"
        keepAspectRatio
        shouldResize={shouldResize}
        onResize={onResize}
        aria-label="Aspect resize"
      />
    )
  }
  const { rerender } = render(
    <div style={{ height: 300 }}>
      <flow.Freeflow
        nodes={[{ ...a, type: 'aspect' }]}
        edges={[]}
        nodeTypes={{ aspect: AspectNode }}
        onNodesChange={onNodesChange}
      />
    </div>,
  )
  const surface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Aspect resize' }), {
    pointerId: 110,
    button: 0,
    clientX: 110,
    clientY: 55,
  })
  fireEvent.pointerMove(surface, { pointerId: 110, clientX: 130, clientY: 60 })
  fireEvent.pointerUp(surface, { pointerId: 110, clientX: 130, clientY: 60 })
  expect(shouldResize).toHaveBeenCalled()
  expect(onResize).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ width: 120, height: 48 }),
  )

  const veto = vi.fn(() => false)
  function VetoNode() {
    return (
      <flow.NodeResizeControl
        position="right"
        shouldResize={veto}
        aria-label="Veto resize"
      />
    )
  }
  rerender(
    <div style={{ height: 300 }}>
      <flow.Freeflow
        nodes={[{ ...a, type: 'veto' }]}
        edges={[]}
        nodeTypes={{ veto: VetoNode }}
        onNodesChange={onNodesChange}
      />
    </div>,
  )
  onNodesChange.mockClear()
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Veto resize' }), {
    pointerId: 111,
    button: 0,
    clientX: 110,
    clientY: 35,
  })
  fireEvent.pointerMove(surface, { pointerId: 111, clientX: 150, clientY: 35 })
  fireEvent.pointerUp(surface, { pointerId: 111, clientX: 150, clientY: 35 })
  expect(veto).toHaveBeenCalled()
  expect(onNodesChange).not.toHaveBeenCalled()
})

it('honors expandParent when dragging child nodes across all boundaries and leaves bounds intact when disabled', () => {
  function ExpandDragHarness({ expandParent }: { expandParent: boolean }) {
    const [nodes, , onNodesChange] = flow.useNodesState<flow.Node>([
      {
        id: 'parent',
        type: 'group',
        position: { x: 40, y: 40 },
        width: 200,
        height: 150,
        data: { label: 'Parent' },
      },
      {
        id: 'child',
        parentId: 'parent',
        expandParent,
        extent: 'parent',
        position: { x: 20, y: 50 },
        width: 100,
        height: 40,
        data: { label: 'Child' },
      },
      {
        id: 'sibling',
        parentId: 'parent',
        position: { x: 110, y: 60 },
        width: 60,
        height: 30,
        data: { label: 'Sibling' },
      },
    ])
    return (
      <div style={{ width: 600, height: 400 }}>
        <flow.Freeflow
          nodes={nodes}
          edges={[]}
          onNodesChange={onNodesChange}
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
          nodeDragThreshold={0}
        />
        <output aria-label="state">{JSON.stringify(nodes)}</output>
      </div>
    )
  }

  const readState = () =>
    JSON.parse(
      screen.getByRole('status', { name: 'state' }).textContent!,
    ) as flow.Node[]
  const byId = (id: string) => readState().find((n) => n.id === id)!

  // Enabled: drag across right & bottom, then across left & top
  const enabled = render(<ExpandDragHarness expandParent={true} />)
  const surface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  const childBody = screen.getByRole('button', { name: 'Select Child node' })

  // Drag right (+120) and bottom (+90): child moves from rel (20,50) -> (140,140), size 100x40 => right=240 (>200), bottom=180 (>150)
  fireEvent.pointerDown(childBody, {
    pointerId: 201,
    button: 0,
    clientX: 110,
    clientY: 110,
  })
  fireEvent.pointerMove(surface, {
    pointerId: 201,
    clientX: 230,
    clientY: 200,
  })
  fireEvent.pointerUp(surface, { pointerId: 201, clientX: 230, clientY: 200 })

  expect(byId('parent')).toMatchObject({
    position: { x: 40, y: 40 },
    width: 240,
    height: 180,
  })
  expect(byId('child').position).toEqual({ x: 140, y: 140 })
  expect(byId('sibling').position).toEqual({ x: 110, y: 60 })

  // Drag left (-170) and top (-160): child moves from abs (180,180) -> abs (10,20), crossing parent (40,40) by (-30,-20)
  fireEvent.pointerDown(childBody, {
    pointerId: 202,
    button: 0,
    clientX: 230,
    clientY: 200,
  })
  fireEvent.pointerMove(surface, { pointerId: 202, clientX: 60, clientY: 40 })
  fireEvent.pointerUp(surface, { pointerId: 202, clientX: 60, clientY: 40 })

  expect(byId('parent')).toMatchObject({
    position: { x: 10, y: 20 },
    width: 270,
    height: 200,
  })
  expect(byId('child').position).toEqual({ x: 0, y: 0 })
  // Sibling stays at absolute (150, 100) => relative (140, 80)
  expect(byId('sibling').position).toEqual({ x: 140, y: 80 })
  enabled.unmount()

  // Disabled: parent bounds and sibling positions do not change
  render(<ExpandDragHarness expandParent={false} />)
  const disabledSurface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  const disabledChild = screen.getByRole('button', {
    name: 'Select Child node',
  })
  fireEvent.pointerDown(disabledChild, {
    pointerId: 203,
    button: 0,
    clientX: 110,
    clientY: 110,
  })
  fireEvent.pointerMove(disabledSurface, {
    pointerId: 203,
    clientX: 300,
    clientY: 300,
  })
  fireEvent.pointerUp(disabledSurface, {
    pointerId: 203,
    clientX: 300,
    clientY: 300,
  })
  expect(byId('parent')).toMatchObject({
    position: { x: 40, y: 40 },
    width: 200,
    height: 150,
  })
  expect(byId('sibling').position).toEqual({ x: 110, y: 60 })
})

it('honors expandParent when resizing child nodes across all boundaries and leaves bounds intact when disabled', () => {
  function ResizableChild() {
    return (
      <>
        <flow.NodeResizeControl
          position="bottom-right"
          aria-label="Resize bottom-right"
        />
        <flow.NodeResizeControl
          position="top-left"
          aria-label="Resize top-left"
        />
        <span>Resizable</span>
      </>
    )
  }
  const nodeTypes: flow.NodeTypes = { resizable: ResizableChild }
  function ExpandResizeHarness({ expandParent }: { expandParent: boolean }) {
    const [nodes, , onNodesChange] = flow.useNodesState<flow.Node>([
      {
        id: 'parent',
        type: 'group',
        position: { x: 40, y: 40 },
        width: 200,
        height: 150,
        data: { label: 'Parent' },
      },
      {
        id: 'child',
        type: 'resizable',
        parentId: 'parent',
        expandParent,
        position: { x: 20, y: 50 },
        width: 100,
        height: 40,
        data: { label: 'Child' },
      },
      {
        id: 'sibling',
        parentId: 'parent',
        position: { x: 110, y: 60 },
        width: 60,
        height: 30,
        data: { label: 'Sibling' },
      },
    ])
    return (
      <div style={{ width: 600, height: 400 }}>
        <flow.Freeflow
          nodes={nodes}
          edges={[]}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
        />
        <output aria-label="resize-state">{JSON.stringify(nodes)}</output>
      </div>
    )
  }

  const readState = () =>
    JSON.parse(
      screen.getByRole('status', { name: 'resize-state' }).textContent!,
    ) as flow.Node[]
  const byId = (id: string) => readState().find((n) => n.id === id)!

  const enabled = render(<ExpandResizeHarness expandParent={true} />)
  const surface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })

  // Resize bottom-right by (+120, +90): child width=220, height=130 => rel right=240 (>200), rel bottom=180 (>150)
  fireEvent.pointerDown(
    screen.getByRole('button', { name: 'Resize bottom-right' }),
    { pointerId: 211, button: 0, clientX: 160, clientY: 130 },
  )
  fireEvent.pointerMove(surface, {
    pointerId: 211,
    clientX: 280,
    clientY: 220,
  })
  fireEvent.pointerUp(surface, { pointerId: 211, clientX: 280, clientY: 220 })

  expect(byId('parent')).toMatchObject({
    position: { x: 40, y: 40 },
    width: 240,
    height: 180,
  })
  expect(byId('sibling').position).toEqual({ x: 110, y: 60 })

  // Resize top-left by (-50, -70): child abs top-left moves from (60,90) -> (10,20), crossing parent (40,40) by (-30,-20)
  fireEvent.pointerDown(
    screen.getByRole('button', { name: 'Resize top-left' }),
    { pointerId: 212, button: 0, clientX: 60, clientY: 90 },
  )
  fireEvent.pointerMove(surface, { pointerId: 212, clientX: 10, clientY: 20 })
  fireEvent.pointerUp(surface, { pointerId: 212, clientX: 10, clientY: 20 })

  expect(byId('parent')).toMatchObject({
    position: { x: 10, y: 20 },
    width: 270,
    height: 200,
  })
  expect(byId('child')).toMatchObject({
    position: { x: 0, y: 0 },
    width: 270,
    height: 200,
  })
  expect(byId('sibling').position).toEqual({ x: 140, y: 80 })
  enabled.unmount()

  // Disabled: parent bounds and sibling remain unchanged
  render(<ExpandResizeHarness expandParent={false} />)
  const disabledSurface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })
  fireEvent.pointerDown(
    screen.getByRole('button', { name: 'Resize bottom-right' }),
    { pointerId: 213, button: 0, clientX: 160, clientY: 130 },
  )
  fireEvent.pointerMove(disabledSurface, {
    pointerId: 213,
    clientX: 280,
    clientY: 220,
  })
  fireEvent.pointerUp(disabledSurface, {
    pointerId: 213,
    clientX: 280,
    clientY: 220,
  })
  expect(byId('parent')).toMatchObject({
    position: { x: 40, y: 40 },
    width: 200,
    height: 150,
  })
  expect(byId('sibling').position).toEqual({ x: 110, y: 60 })
})

it('renders distinct connection-line preview geometry for step, smoothstep, simplebezier, bezier, and straight before pointer release', () => {
  const sourceNode: flow.Node = {
    id: 'src',
    position: { x: 100, y: 100 },
    width: 100,
    height: 40,
    sourcePosition: flow.Position.Right,
    data: { label: 'Source' },
  }
  const capturePreview = (
    type: flow.ConnectionLineType,
    pointer: { x: number; y: number },
  ) => {
    const view = render(
      <div style={{ width: 600, height: 400 }}>
        <flow.Freeflow
          nodes={[sourceNode]}
          edges={[]}
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
          connectionLineType={type}
        />
      </div>,
    )
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Connect from Source' }),
      { pointerId: 220, button: 0, clientX: 200, clientY: 120 },
    )
    fireEvent.pointerMove(surface, {
      pointerId: 220,
      clientX: pointer.x,
      clientY: pointer.y,
    })
    const d = view.container
      .querySelector('.freeflow__connection-path')
      ?.getAttribute('d')
    view.unmount()
    return d
  }

  // Forward drag from right handle (200, 120) to (340, 220)
  const forward = { x: 340, y: 220 }
  const stepPath = capturePreview(flow.ConnectionLineType.Step, forward)
  const smoothStepPath = capturePreview(
    flow.ConnectionLineType.SmoothStep,
    forward,
  )
  const simpleBezierForward = capturePreview(
    flow.ConnectionLineType.SimpleBezier,
    forward,
  )
  const straightPath = capturePreview(flow.ConnectionLineType.Straight, forward)

  expect(stepPath).toBe(
    flow.getSmoothStepPath({
      sourceX: 200,
      sourceY: 120,
      sourcePosition: flow.Position.Right,
      targetX: 340,
      targetY: 220,
      targetPosition: flow.Position.Left,
      borderRadius: 0,
    })[0],
  )
  expect(smoothStepPath).toBe(
    flow.getSmoothStepPath({
      sourceX: 200,
      sourceY: 120,
      sourcePosition: flow.Position.Right,
      targetX: 340,
      targetY: 220,
      targetPosition: flow.Position.Left,
    })[0],
  )
  expect(smoothStepPath).not.toBe(stepPath)
  expect(simpleBezierForward).toBe(
    flow.getSimpleBezierPath({
      sourceX: 200,
      sourceY: 120,
      sourcePosition: flow.Position.Right,
      targetX: 340,
      targetY: 220,
      targetPosition: flow.Position.Left,
    })[0],
  )
  expect(straightPath).toBe(
    flow.getStraightPath({
      sourceX: 200,
      sourceY: 120,
      targetX: 340,
      targetY: 220,
    })[0],
  )

  // Backward drag from right handle (200, 120) to (80, 220): SimpleBezier differs from Bezier
  const backward = { x: 80, y: 220 }
  const simpleBezierBack = capturePreview(
    flow.ConnectionLineType.SimpleBezier,
    backward,
  )
  const bezierBack = capturePreview(flow.ConnectionLineType.Bezier, backward)
  expect(simpleBezierBack).toBe(
    flow.getSimpleBezierPath({
      sourceX: 200,
      sourceY: 120,
      sourcePosition: flow.Position.Right,
      targetX: 80,
      targetY: 220,
      targetPosition: flow.Position.Left,
    })[0],
  )
  expect(bezierBack).toBe(
    flow.getBezierPath({
      sourceX: 200,
      sourceY: 120,
      sourcePosition: flow.Position.Right,
      targetX: 80,
      targetY: 220,
      targetPosition: flow.Position.Left,
    })[0],
  )
  expect(simpleBezierBack).not.toBe(bezierBack)
})

it('forwards originating events, viewports, and callback order to onMoveStart, onMove, and onMoveEnd', async () => {
  const log: {
    phase: 'start' | 'move' | 'end'
    event: MouseEvent | TouchEvent | null
    viewport: flow.Viewport
  }[] = []
  let api: flow.FreeflowInstance | undefined
  render(
    <div style={{ width: 600, height: 400 }}>
      <flow.Freeflow
        nodes={[a]}
        edges={[] as flow.Edge[]}
        defaultViewport={{ x: 0, y: 0, zoom: 1 }}
        onInit={(instance) => {
          api = instance
        }}
        onMoveStart={(event, viewport) =>
          log.push({ phase: 'start', event, viewport })
        }
        onMove={(event, viewport) =>
          log.push({ phase: 'move', event, viewport })
        }
        onMoveEnd={(event, viewport) =>
          log.push({ phase: 'end', event, viewport })
        }
      />
    </div>,
  )
  const surface = screen.getByRole('button', {
    name: 'Canvas interaction surface',
  })

  // 1. Pointer pan
  log.length = 0
  fireEvent.pointerDown(surface, {
    pointerId: 230,
    button: 0,
    clientX: 100,
    clientY: 100,
  })
  fireEvent.pointerMove(surface, {
    pointerId: 230,
    clientX: 140,
    clientY: 125,
  })
  fireEvent.pointerUp(surface, { pointerId: 230, clientX: 140, clientY: 125 })
  expect(log.map((entry) => entry.phase)).toEqual(['start', 'move', 'end'])
  expect(log[0].event).toBeInstanceOf(Event)
  expect(log[0].event?.type).toBe('pointerdown')
  expect(log[0].viewport).toEqual({ x: 0, y: 0, zoom: 1 })
  expect(log[1].event).toBeInstanceOf(Event)
  expect(log[1].event?.type).toBe('pointermove')
  expect(log[1].viewport).toEqual({ x: 40, y: 25, zoom: 1 })
  expect(log[2].event).toBeInstanceOf(Event)
  expect(log[2].event?.type).toBe('pointerup')
  expect(log[2].viewport).toEqual({ x: 40, y: 25, zoom: 1 })

  // 2. Wheel zoom
  log.length = 0
  fireEvent.wheel(surface, { deltaY: -100, clientX: 200, clientY: 150 })
  expect(log.map((entry) => entry.phase)).toEqual(['start', 'move', 'end'])
  expect(log[0].event).toBeInstanceOf(WheelEvent)
  expect(log[1].event).toBeInstanceOf(WheelEvent)
  expect(log[2].event).toBeInstanceOf(WheelEvent)
  expect(log[0].viewport).toEqual({ x: 40, y: 25, zoom: 1 })
  expect(log[1].viewport.zoom).toBeGreaterThan(1)
  expect(log[2].viewport).toEqual(log[1].viewport)

  // 3. Programmatic viewport change
  const beforeProgrammatic = log[2].viewport
  log.length = 0
  await act(async () => {
    await api!.setViewport({ x: 12, y: 34, zoom: 1.5 })
  })
  expect(log.map((entry) => entry.phase)).toEqual(['start', 'move', 'end'])
  expect(log.every((entry) => entry.event === null)).toBe(true)
  expect(log[0].viewport).toEqual(beforeProgrammatic)
  expect(log[1].viewport).toEqual({ x: 12, y: 34, zoom: 1.5 })
  expect(log[2].viewport).toEqual({ x: 12, y: 34, zoom: 1.5 })
})
