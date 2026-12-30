import {
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Canvas from './Canvas'
import type { Graph } from './model'

const graph: Graph = {
  nodes: [
    {
      id: 'a',
      label: 'Trigger',
      kind: 'trigger',
      x: 40,
      y: 40,
      width: 160,
      height: 80,
      color: '#6366f1',
    },
    {
      id: 'b',
      label: 'Action',
      kind: 'action',
      x: 360,
      y: 180,
      width: 160,
      height: 80,
      color: '#f97316',
    },
  ],
  edges: [],
}

function renderCanvas(overrides: Partial<Parameters<typeof Canvas>[0]> = {}) {
  const props: Parameters<typeof Canvas>[0] = {
    graph,
    onChange: vi.fn(),
    selection: [],
    onSelect: vi.fn(),
    tool: 'select',
    snap: false,
    ...overrides,
  }
  return { ...render(<Canvas {...props} />), props }
}

describe('Canvas', () => {
  it('renders nodes, canvas controls, and a minimap', () => {
    renderCanvas()
    expect(
      screen.getByRole('group', { name: 'Trigger node' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fit view' })).toBeInTheDocument()
    expect(screen.getByLabelText('Minimap')).toBeInTheDocument()
  })

  it('disables unavailable zoom directions and locked handles', async () => {
    const user = userEvent.setup()
    const { rerender, props } = renderCanvas({
      minZoom: 0.5,
      maxZoom: 2,
      viewport: { x: 0, y: 0, zoom: 2 },
    })
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled()
    rerender(<Canvas {...props} viewport={{ x: 0, y: 0, zoom: 0.5 }} />)
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
    await user.click(
      screen.getByRole('button', { name: 'Toggle interactivity' }),
    )
    expect(
      screen.getByRole('button', { name: 'Connect from Trigger' }),
    ).toBeDisabled()
  })

  it('selects a node through the user-facing node surface', async () => {
    const user = userEvent.setup()
    const { props } = renderCanvas()
    await user.click(screen.getByRole('button', { name: 'Select Action node' }))
    expect(props.onSelect).toHaveBeenCalledWith(['b'])
  })

  it('connects two nodes using their handles', async () => {
    const user = userEvent.setup()
    const { props } = renderCanvas()
    await user.click(
      screen.getByRole('button', { name: 'Connect from Trigger' }),
    )
    await user.click(screen.getByRole('button', { name: 'Connect to Action' }))
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        edges: [
          expect.objectContaining({ source: 'a', target: 'b', type: 'bezier' }),
        ],
      }),
    )
  })

  it('deletes selected nodes and their connected edges from the keyboard', () => {
    const connectedGraph: Graph = {
      ...graph,
      edges: [
        { id: 'a-b', source: 'a', target: 'b', label: '', type: 'straight' },
      ],
    }
    const { props } = renderCanvas({ graph: connectedGraph, selection: ['a'] })
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Canvas interaction surface' }),
      { key: 'Delete' },
    )
    expect(props.onChange).toHaveBeenCalledWith({
      nodes: [graph.nodes[1]],
      edges: [],
    })
  })

  it('reports palette drops in flow coordinates', () => {
    const onPaletteDrop = vi.fn()
    renderCanvas({ onPaletteDrop })
    const canvas = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    const drop = createEvent.drop(canvas, {
      dataTransfer: {
        getData: (type: string) =>
          type === 'application/freeflow-kind' ? 'condition' : '',
        types: ['application/freeflow-kind'],
      },
    })
    Object.defineProperties(drop, {
      clientX: { value: 200 },
      clientY: { value: 180 },
    })
    fireEvent(canvas, drop)
    expect(onPaletteDrop).toHaveBeenCalledWith('condition', 100, 100)
  })

  it('drags nodes in flow coordinates', () => {
    const { props } = renderCanvas()
    const node = screen.getByRole('button', { name: 'Select Trigger node' })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(node, {
      pointerId: 1,
      button: 0,
      clientX: 140,
      clientY: 120,
    })
    fireEvent.pointerMove(surface, { pointerId: 1, clientX: 180, clientY: 160 })
    fireEvent.pointerUp(surface, { pointerId: 1, clientX: 180, clientY: 160 })
    expect(props.onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({ id: 'a', x: 80, y: 80 }),
        ]),
      }),
    )
  })

  it('selects intersecting nodes with a marquee gesture', () => {
    const { props } = renderCanvas()
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(surface, {
      pointerId: 1,
      button: 0,
      clientX: 100,
      clientY: 80,
    })
    fireEvent.pointerMove(surface, { pointerId: 1, clientX: 310, clientY: 220 })
    fireEvent.pointerUp(surface, { pointerId: 1, clientX: 310, clientY: 220 })
    expect(props.onSelect).toHaveBeenLastCalledWith(['a'])
  })

  it('moves selected nodes from the keyboard', () => {
    const { props } = renderCanvas({ selection: ['a'] })
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Canvas interaction surface' }),
      { key: 'ArrowRight' },
    )
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({ id: 'a', x: 41, y: 40 }),
        ]),
      }),
    )
  })

  it('zooms around a two-pointer pinch', () => {
    const onViewportChange = vi.fn()
    renderCanvas({ onViewportChange })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(surface, {
      pointerId: 1,
      button: 0,
      clientX: 120,
      clientY: 120,
    })
    fireEvent.pointerDown(surface, {
      pointerId: 2,
      button: 0,
      clientX: 220,
      clientY: 120,
    })
    fireEvent.pointerMove(surface, { pointerId: 2, clientX: 320, clientY: 120 })
    expect(onViewportChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ zoom: 2 }),
    )
  })

  it('parents a node when it is dropped inside a group', () => {
    const grouped: Graph = {
      nodes: [
        graph.nodes[0],
        {
          id: 'group',
          label: 'Group',
          kind: 'group',
          x: 300,
          y: 180,
          width: 360,
          height: 260,
          color: '#94a3b8',
        },
      ],
      edges: [],
    }
    const { props } = renderCanvas({ graph: grouped })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Select Trigger node' }),
      {
        pointerId: 1,
        button: 0,
        clientX: 140,
        clientY: 120,
      },
    )
    fireEvent.pointerMove(surface, { pointerId: 1, clientX: 460, clientY: 320 })
    fireEvent.pointerUp(surface, { pointerId: 1, clientX: 460, clientY: 320 })
    expect(props.onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({ id: 'a', parentId: 'group' }),
        ]),
      }),
    )
  })

  it('opens built-in node actions and duplicates the node', async () => {
    const user = userEvent.setup()
    const { props } = renderCanvas()
    fireEvent.contextMenu(
      screen.getByRole('button', { name: 'Select Trigger node' }),
      {
        clientX: 20,
        clientY: 20,
      },
    )
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }))
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({ label: 'Trigger', x: 64, y: 64 }),
        ]),
      }),
    )
  })

  it('honors bounded wheel zoom and pan-on-drag input options', () => {
    const onViewportChange = vi.fn()
    renderCanvas({
      minZoom: 0.8,
      maxZoom: 1.1,
      zoomOnScroll: true,
      panOnDrag: true,
      selectionOnDrag: false,
      onViewportChange,
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.wheel(surface, { deltaY: 10000, clientX: 100, clientY: 100 })
    expect(onViewportChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ zoom: 0.8 }),
    )
    fireEvent.pointerDown(surface, {
      pointerId: 4,
      button: 0,
      clientX: 100,
      clientY: 100,
    })
    fireEvent.pointerMove(surface, { pointerId: 4, clientX: 180, clientY: 140 })
    fireEvent.pointerUp(surface, { pointerId: 4, clientX: 180, clientY: 140 })
    expect(onViewportChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ x: 160, y: 104 }),
    )
  })

  it('zooms around the canvas center at half speed regardless of cursor position', () => {
    const onViewportChange = vi.fn()
    renderCanvas({
      viewport: { x: 0, y: 0, zoom: 1 },
      zoomOnScroll: true,
      onViewportChange,
    })
    const canvas = screen.getByRole('region', { name: 'Workflow canvas' })
    Object.defineProperty(canvas, 'clientWidth', { value: 800 })
    Object.defineProperty(canvas, 'clientHeight', { value: 600 })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })

    fireEvent.wheel(surface, { deltaY: -100, clientX: 50, clientY: 40 })
    const expectedZoom = Math.exp(100 * 0.0025)
    const call = onViewportChange.mock.calls.at(-1)?.[0]
    expect(call.zoom).toBeCloseTo(expectedZoom, 6)
    expect(call.x).toBeCloseTo(400 - 400 * expectedZoom, 6)
    expect(call.y).toBeCloseTo(300 - 300 * expectedZoom, 6)

    onViewportChange.mockClear()
    fireEvent.dblClick(surface, { clientX: 50, clientY: 40 })
    const dblCall = onViewportChange.mock.calls.at(-1)?.[0]
    expect(dblCall.zoom).toBeCloseTo(1.2, 6)
    expect(dblCall.x).toBeCloseTo(400 - 400 * 1.2, 6)
    expect(dblCall.y).toBeCloseTo(300 - 300 * 1.2, 6)
  })

  it('marks the canvas as pannable when drag-panning is enabled', () => {
    const { rerender, props } = renderCanvas({
      tool: 'select',
      panOnDrag: true,
      selectionOnDrag: false,
    })
    const canvas = screen.getByRole('region', { name: 'Workflow canvas' })
    expect(canvas).toHaveClass('flow-canvas--pannable')

    rerender(<Canvas {...props} panOnDrag={false} />)
    expect(canvas).not.toHaveClass('flow-canvas--pannable')
  })

  it('allows deletion to be vetoed before graph mutation', async () => {
    const onBeforeDelete = vi.fn(async () => false)
    const { props } = renderCanvas({ selection: ['a'], onBeforeDelete })
    fireEvent.keyDown(
      screen.getByRole('button', { name: 'Canvas interaction surface' }),
      { key: 'Delete' },
    )
    await waitFor(() => expect(onBeforeDelete).toHaveBeenCalled())
    expect(props.onChange).not.toHaveBeenCalled()
  })

  it('uses custom x and y snap increments while dragging', () => {
    const { props } = renderCanvas({ snap: true, snapGrid: [25, 10] })
    const node = screen.getByRole('button', { name: 'Select Trigger node' })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(node, {
      pointerId: 31,
      button: 0,
      clientX: 140,
      clientY: 120,
    })
    fireEvent.pointerMove(surface, {
      pointerId: 31,
      clientX: 157,
      clientY: 127,
    })
    fireEvent.pointerUp(surface, { pointerId: 31, clientX: 157, clientY: 127 })
    expect(props.onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({ id: 'a', x: 50, y: 50 }),
        ]),
      }),
    )
  })

  it('restricts and scales wheel panning by mode', () => {
    const onViewportChange = vi.fn()
    renderCanvas({
      zoomOnScroll: false,
      panOnScroll: true,
      panOnScrollMode: 'horizontal',
      panOnScrollSpeed: 2,
      onViewportChange,
    })
    fireEvent.wheel(
      screen.getByRole('button', { name: 'Canvas interaction surface' }),
      {
        deltaX: 12,
        deltaY: 80,
      },
    )
    expect(onViewportChange).toHaveBeenLastCalledWith({ x: 76, y: 80, zoom: 1 })
  })

  it('uses controlled viewport zoom controls and vertical wheel mode', async () => {
    const user = userEvent.setup()
    const onViewportChange = vi.fn()
    const { rerender, props } = renderCanvas({
      viewport: { x: 20, y: 30, zoom: 1 },
      onViewportChange,
    })
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    await user.click(screen.getByRole('button', { name: 'Zoom out' }))
    expect(onViewportChange).toHaveBeenCalledTimes(2)
    rerender(
      <Canvas
        {...props}
        viewport={undefined}
        zoomOnScroll={false}
        panOnScroll
        panOnScrollMode="vertical"
        panOnScrollSpeed={2}
      />,
    )
    fireEvent.wheel(
      screen.getByRole('button', { name: 'Canvas interaction surface' }),
      {
        deltaX: 60,
        deltaY: 10,
      },
    )
    expect(onViewportChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ zoom: 1 }),
    )
  })

  it('supports alternate pan buttons and selection activation keys', () => {
    const onViewportChange = vi.fn()
    const { props } = renderCanvas({
      panOnDrag: [2],
      selectionOnDrag: false,
      selectionKeyCode: 's',
      onViewportChange,
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(surface, {
      pointerId: 40,
      button: 2,
      clientX: 100,
      clientY: 100,
    })
    fireEvent.pointerMove(surface, {
      pointerId: 40,
      clientX: 130,
      clientY: 120,
    })
    fireEvent.pointerUp(surface, { pointerId: 40, clientX: 130, clientY: 120 })
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 130,
      y: 100,
      zoom: 1,
    })
    fireEvent.keyDown(window, { key: 's' })
    fireEvent.pointerDown(surface, {
      pointerId: 41,
      button: 0,
      clientX: 100,
      clientY: 80,
    })
    fireEvent.pointerMove(surface, {
      pointerId: 41,
      clientX: 310,
      clientY: 220,
    })
    fireEvent.pointerUp(surface, { pointerId: 41, clientX: 310, clientY: 220 })
    fireEvent.keyUp(window, { key: 's' })
    expect(props.onSelect).toHaveBeenLastCalledWith(['a'])
  })

  it.each([
    ['Meta', { metaKey: true }],
    ['Control', { ctrlKey: true }],
    ['Alt', { altKey: true }],
  ] as const)(
    'adds marquee selections with the %s modifier',
    (key, modifier) => {
      const { props } = renderCanvas({
        selection: ['a'],
        multiSelectionKeyCode: key,
      })
      const surface = screen.getByRole('button', {
        name: 'Canvas interaction surface',
      })
      fireEvent.pointerDown(surface, {
        pointerId: 45,
        button: 0,
        clientX: 430,
        clientY: 240,
        ...modifier,
      })
      fireEvent.pointerMove(surface, {
        pointerId: 45,
        clientX: 650,
        clientY: 380,
      })
      fireEvent.pointerUp(surface, {
        pointerId: 45,
        clientX: 650,
        clientY: 380,
      })
      expect(props.onSelect).toHaveBeenLastCalledWith(['a', 'b'])
    },
  )

  it('pans freely and honors ctrl-wheel zoom activation', () => {
    const onViewportChange = vi.fn()
    const { rerender, props } = renderCanvas({
      zoomOnScroll: false,
      panOnScroll: true,
      panOnScrollMode: 'free',
      onViewportChange,
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.wheel(surface, { deltaX: 10, deltaY: 20 })
    expect(onViewportChange).toHaveBeenLastCalledWith({ x: 90, y: 60, zoom: 1 })
    rerender(
      <Canvas
        {...props}
        zoomOnScroll={false}
        panOnScroll={false}
        zoomActivationKeyCode={null}
      />,
    )
    fireEvent.wheel(surface, {
      deltaX: 1,
      deltaY: 40,
      shiftKey: true,
      clientX: 100,
      clientY: 100,
    })
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 50,
      y: 60,
      zoom: 1,
    })
    fireEvent.wheel(surface, {
      deltaY: 40,
      ctrlKey: true,
      clientX: 100,
      clientY: 100,
    })
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 50,
      y: 20,
      zoom: 1,
    })
  })

  it('moves group descendants together', () => {
    const grouped: Graph = {
      nodes: [
        {
          id: 'group',
          label: 'Group',
          kind: 'group',
          x: 20,
          y: 20,
          width: 300,
          height: 220,
          color: '#999',
        },
        { ...graph.nodes[0], parentId: 'group', x: 60, y: 70 },
      ],
      edges: [],
    }
    const { props } = renderCanvas({ graph: grouped, selection: ['group'] })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Select Group node' }),
      {
        pointerId: 46,
        button: 0,
        clientX: 120,
        clientY: 100,
      },
    )
    fireEvent.pointerMove(surface, {
      pointerId: 46,
      clientX: 150,
      clientY: 130,
    })
    fireEvent.pointerUp(surface, { pointerId: 46, clientX: 150, clientY: 130 })
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({ id: 'group', x: 50, y: 50 }),
          expect.objectContaining({ id: 'a', x: 90, y: 100 }),
        ]),
      }),
    )
  })

  it('drops connections onto nearby handles within the connection radius', () => {
    const onHandleConnect = vi.fn()
    const handles = [
      {
        nodeId: 'a',
        id: 'out',
        type: 'source' as const,
        x: 200,
        y: 80,
        position: 'right' as const,
      },
      {
        nodeId: 'b',
        id: 'in',
        type: 'target' as const,
        x: 360,
        y: 220,
        position: 'left' as const,
      },
    ]
    renderCanvas({
      handles,
      customHandleNodeIds: ['a', 'b'],
      onHandleConnect,
      connectionRadius: 30,
      renderNode: (node) => (
        <button
          type="button"
          data-flow-handle=""
          data-node-id={node.id}
          data-handle-id={node.id === 'a' ? 'out' : 'in'}
          data-handle-type={node.id === 'a' ? 'source' : 'target'}
        >
          {node.id} handle
        </button>
      ),
    })
    const original = Object.getOwnPropertyDescriptor(
      document,
      'elementFromPoint',
    )
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: () => null,
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(screen.getByRole('button', { name: 'a handle' }), {
      pointerId: 47,
      button: 0,
      clientX: 300,
      clientY: 160,
    })
    fireEvent.pointerMove(surface, {
      pointerId: 47,
      clientX: 460,
      clientY: 300,
    })
    fireEvent.pointerUp(surface, { pointerId: 47, clientX: 460, clientY: 300 })
    if (original) Object.defineProperty(document, 'elementFromPoint', original)
    else Reflect.deleteProperty(document, 'elementFromPoint')
    expect(onHandleConnect).toHaveBeenCalledWith({
      source: 'a',
      target: 'b',
      sourceHandle: 'out',
      targetHandle: 'in',
    })
  })

  it('drags manual edge control points and reconnects endpoints', () => {
    const connected: Graph = {
      ...graph,
      edges: [
        {
          id: 'edge-a-b',
          source: 'a',
          target: 'b',
          label: 'route',
          type: 'step',
          points: [{ x: 260, y: 120 }],
        },
      ],
    }
    const onHandleReconnect = vi.fn()
    const { container, props } = renderCanvas({
      graph: connected,
      selection: ['edge-a-b'],
      onHandleReconnect,
      edgeHandles: {
        'edge-a-b': { sourceHandle: null, targetHandle: null },
      },
    })
    const control = container.querySelector('.flow-edge__control')
    const endpoints = container.querySelectorAll('.flow-edge__endpoint')
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    expect(control).not.toBeNull()
    fireEvent.pointerDown(control!, {
      pointerId: 50,
      button: 0,
      clientX: 360,
      clientY: 200,
    })
    fireEvent.pointerMove(surface, {
      pointerId: 50,
      clientX: 380,
      clientY: 220,
    })
    fireEvent.pointerUp(surface, { pointerId: 50, clientX: 380, clientY: 220 })
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        edges: [expect.objectContaining({ points: [{ x: 280, y: 140 }] })],
      }),
    )

    const target = screen.getByRole('button', { name: 'Connect to Trigger' })
    const original = Object.getOwnPropertyDescriptor(
      document,
      'elementFromPoint',
    )
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: () => target,
    })
    fireEvent.pointerDown(endpoints[1], {
      pointerId: 51,
      button: 0,
      clientX: 460,
      clientY: 220,
    })
    fireEvent.pointerMove(surface, {
      pointerId: 51,
      clientX: 140,
      clientY: 120,
    })
    fireEvent.pointerUp(surface, { pointerId: 51, clientX: 140, clientY: 120 })
    if (original) Object.defineProperty(document, 'elementFromPoint', original)
    else Reflect.deleteProperty(document, 'elementFromPoint')
    expect(onHandleReconnect).toHaveBeenCalledWith(
      'edge-a-b',
      expect.objectContaining({ target: 'a' }),
    )
  })

  it('edits edge labels and deletes edges from their context menu', async () => {
    const user = userEvent.setup()
    const connected: Graph = {
      ...graph,
      edges: [
        {
          id: 'edge-a-b',
          source: 'a',
          target: 'b',
          label: 'Old label',
          type: 'straight',
        },
      ],
    }
    const { container, props } = renderCanvas({ graph: connected })
    fireEvent.dblClick(screen.getByText('Old label'))
    const input = screen.getByRole('textbox', { name: 'Edge label' })
    fireEvent.change(input, { target: { value: 'New label' } })
    fireEvent.blur(input)
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        edges: [expect.objectContaining({ label: 'New label' })],
      }),
    )
    fireEvent.contextMenu(container.querySelector('.flow-edge__hit')!, {
      clientX: 15,
      clientY: 20,
    })
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(props.onChange).toHaveBeenLastCalledWith({
      nodes: graph.nodes,
      edges: [],
    })
  })

  it('resizes selected nodes with the built-in resize control', () => {
    const { props } = renderCanvas({ selection: ['a'] })
    const control = screen.getByRole('button', { name: 'Resize Trigger' })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(control, {
      pointerId: 60,
      button: 0,
      clientX: 300,
      clientY: 200,
    })
    fireEvent.pointerMove(surface, {
      pointerId: 60,
      clientX: 340,
      clientY: 230,
    })
    fireEvent.pointerUp(surface, { pointerId: 60, clientX: 340, clientY: 230 })
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({ id: 'a', width: 200, height: 110 }),
        ]),
      }),
    )
  })

  it('fires pane and selection lifecycle callbacks', () => {
    const callbacks = {
      onPaneClick: vi.fn(),
      onPaneContextMenu: vi.fn(),
      onSelectionStart: vi.fn(),
      onSelectionEnd: vi.fn(),
      onSelectionDragStart: vi.fn(),
      onSelectionDrag: vi.fn(),
      onSelectionDragStop: vi.fn(),
      onSelectionContextMenu: vi.fn(),
    }
    renderCanvas({ ...callbacks })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.click(surface)
    fireEvent.contextMenu(surface)
    fireEvent.pointerDown(surface, {
      pointerId: 70,
      button: 0,
      clientX: 100,
      clientY: 80,
    })
    fireEvent.pointerMove(surface, {
      pointerId: 70,
      clientX: 310,
      clientY: 220,
    })
    fireEvent.pointerUp(surface, { pointerId: 70, clientX: 310, clientY: 220 })
    expect(callbacks.onPaneClick).toHaveBeenCalled()
    expect(callbacks.onPaneContextMenu).toHaveBeenCalled()
    expect(callbacks.onSelectionStart).toHaveBeenCalled()
    expect(callbacks.onSelectionDragStart).toHaveBeenCalled()
    expect(callbacks.onSelectionDrag).toHaveBeenCalled()
    expect(callbacks.onSelectionDragStop).toHaveBeenCalled()
    expect(callbacks.onSelectionEnd).toHaveBeenCalled()
  })

  it.each([
    'straight',
    'step',
    'smoothstep',
    'simplebezier',
    'bezier',
  ] as const)(
    'renders a %s connection preview from positioned handles',
    (connectionLineType) => {
      const handles = [
        {
          nodeId: 'a',
          id: null,
          type: 'source' as const,
          x: 120,
          y: 40,
          position: 'top' as const,
        },
      ]
      const { container } = renderCanvas({ handles, connectionLineType })
      const source = screen.getByRole('button', {
        name: 'Connect from Trigger',
      })
      const surface = screen.getByRole('button', {
        name: 'Canvas interaction surface',
      })
      fireEvent.pointerDown(source, {
        pointerId: 80,
        button: 0,
        clientX: 220,
        clientY: 120,
      })
      fireEvent.pointerMove(surface, {
        pointerId: 80,
        clientX: 320,
        clientY: 220,
      })
      expect(container.querySelector('.flow-edge--preview')).toHaveAttribute(
        'd',
        expect.stringMatching(/^M\s*120[ ,]40/),
      )
    },
  )

  it('curves a preview outward from a left handle', () => {
    const handles = [
      {
        nodeId: 'a',
        id: null,
        type: 'source' as const,
        x: 40,
        y: 80,
        position: 'left' as const,
      },
    ]
    const { container } = renderCanvas({
      handles,
      connectionLineType: 'bezier',
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Connect from Trigger' }),
      {
        pointerId: 81,
        button: 0,
        clientX: 140,
        clientY: 160,
      },
    )
    fireEvent.pointerMove(surface, {
      pointerId: 81,
      clientX: 260,
      clientY: 160,
    })
    expect(container.querySelector('.flow-edge--preview')).toHaveAttribute(
      'd',
      expect.stringContaining('C'),
    )
  })

  it('renders routed edge variants for every handle direction', () => {
    const routed: Graph = {
      nodes: graph.nodes,
      edges: [
        { id: 'bezier', source: 'a', target: 'b', label: '', type: 'bezier' },
        { id: 'step', source: 'b', target: 'a', label: '', type: 'step' },
        {
          id: 'points',
          source: 'a',
          target: 'b',
          label: '',
          type: 'bezier',
          points: [{ x: 270, y: 90 }],
        },
        {
          id: 'vertical-step',
          source: 'a',
          target: 'b',
          label: '',
          type: 'step',
        },
        {
          id: 'top-right',
          source: 'a',
          target: 'b',
          label: '',
          type: 'bezier',
        },
      ],
    }
    const handles = [
      {
        nodeId: 'a',
        id: 'left',
        type: 'source' as const,
        x: 40,
        y: 80,
        position: 'left' as const,
      },
      {
        nodeId: 'b',
        id: 'bottom',
        type: 'target' as const,
        x: 440,
        y: 260,
        position: 'bottom' as const,
      },
      {
        nodeId: 'b',
        id: 'right',
        type: 'source' as const,
        x: 520,
        y: 220,
        position: 'right' as const,
      },
      {
        nodeId: 'a',
        id: 'top',
        type: 'target' as const,
        x: 120,
        y: 40,
        position: 'top' as const,
      },
      {
        nodeId: 'a',
        id: 'same-bottom',
        type: 'source' as const,
        x: 200,
        y: 40,
        position: 'bottom' as const,
      },
      {
        nodeId: 'b',
        id: 'same-top',
        type: 'target' as const,
        x: 200,
        y: 300,
        position: 'top' as const,
      },
      {
        nodeId: 'a',
        id: 'top-source',
        type: 'source' as const,
        x: 120,
        y: 40,
        position: 'top' as const,
      },
      {
        nodeId: 'b',
        id: 'right-target',
        type: 'target' as const,
        x: 520,
        y: 220,
        position: 'right' as const,
      },
    ]
    const { container } = renderCanvas({
      graph: routed,
      handles,
      edgeHandles: {
        bezier: { sourceHandle: 'left', targetHandle: 'bottom' },
        step: { sourceHandle: 'right', targetHandle: 'top' },
        points: { sourceHandle: 'left', targetHandle: 'bottom' },
        'vertical-step': {
          sourceHandle: 'same-bottom',
          targetHandle: 'same-top',
        },
        'top-right': {
          sourceHandle: 'top-source',
          targetHandle: 'right-target',
        },
      },
    })
    expect(container.querySelectorAll('.flow-edge')).toHaveLength(5)
    expect(
      container.querySelector('[data-id="points"] .flow-edge'),
    ).toHaveAttribute('d', expect.stringContaining('L 270 90'))
  })

  it('routes a default step edge around nodes', () => {
    const stepped: Graph = {
      ...graph,
      edges: [
        {
          id: 'step-default',
          source: 'a',
          target: 'b',
          label: '',
          type: 'step',
        },
      ],
    }
    const { container } = renderCanvas({ graph: stepped })
    expect(container.querySelector('.flow-edge')).toHaveAttribute(
      'd',
      expect.stringContaining(' L '),
    )
  })

  it('fits populated and empty canvases and navigates the minimap', async () => {
    const user = userEvent.setup()
    const onViewportChange = vi.fn()
    const { container, rerender, props } = renderCanvas({ onViewportChange })
    const canvas = container.querySelector('.flow-canvas')!
    Object.defineProperties(canvas, {
      clientWidth: { configurable: true, value: 800 },
      clientHeight: { configurable: true, value: 600 },
    })
    await user.click(screen.getByRole('button', { name: 'Fit view' }))
    expect(onViewportChange).toHaveBeenCalled()
    const minimap = screen.getByRole('button', { name: 'Minimap' })
    Object.defineProperty(minimap, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        left: 0,
        top: 0,
        width: 150,
        height: 90,
        right: 150,
        bottom: 90,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    })
    fireEvent.click(minimap, { clientX: 75, clientY: 45 })
    expect(onViewportChange).toHaveBeenCalledTimes(2)
    rerender(<Canvas {...props} graph={{ nodes: [], edges: [] }} />)
    expect(
      screen.getByRole('button', { name: 'Minimap' }),
    ).toBeEmptyDOMElement()
  })

  it('reports live interaction state across pan, selection, and connections', () => {
    const onInteractionChange = vi.fn()
    renderCanvas({
      panOnDrag: true,
      selectionOnDrag: false,
      onInteractionChange,
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(surface, {
      pointerId: 100,
      button: 0,
      clientX: 100,
      clientY: 100,
    })
    expect(onInteractionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ paneDragging: true }),
    )
    fireEvent.pointerUp(surface, { pointerId: 100, clientX: 100, clientY: 100 })
    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Connect from Trigger' }),
      {
        pointerId: 101,
        button: 0,
        clientX: 200,
        clientY: 120,
      },
    )
    fireEvent.pointerMove(surface, {
      pointerId: 101,
      clientX: 260,
      clientY: 160,
    })
    expect(onInteractionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        connection: expect.objectContaining({
          inProgress: true,
          fromNodeId: 'a',
        }),
      }),
    )
  })

  it('handles keyboard navigation, movement, escape, and custom delete keys', async () => {
    const onBeforeDelete = vi.fn(async () => true)
    const { props } = renderCanvas({
      selection: ['a'],
      snapGrid: [25, 10],
      deleteKeyCode: 'x',
      onBeforeDelete,
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.keyDown(surface, { key: 'Tab' })
    fireEvent.keyDown(surface, { key: 'Tab', shiftKey: true })
    fireEvent.keyDown(surface, { key: 'ArrowDown', shiftKey: true })
    fireEvent.keyDown(surface, { key: 'ArrowLeft' })
    fireEvent.keyDown(surface, { key: 'Escape' })
    fireEvent.keyDown(surface, { key: 'x' })
    await waitFor(() => expect(onBeforeDelete).toHaveBeenCalled())
    expect(props.onSelect).toHaveBeenCalledWith(['b'])
    expect(props.onSelect).toHaveBeenCalledWith([])
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({ id: 'a', y: 50 }),
        ]),
      }),
    )
  })

  it('constrains viewport translation and supports activation-key zoom', () => {
    const onViewportChange = vi.fn()
    const { container } = renderCanvas({
      translateExtent: [
        [0, 0],
        [500, 400],
      ],
      zoomOnScroll: false,
      zoomActivationKeyCode: 'z',
      noWheelClassName: 'skip-wheel',
      onViewportChange,
    })
    const canvas = container.querySelector('.flow-canvas')!
    Object.defineProperties(canvas, {
      clientWidth: { configurable: true, value: 300 },
      clientHeight: { configurable: true, value: 200 },
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    surface.classList.add('skip-wheel')
    const before = onViewportChange.mock.calls.length
    fireEvent.wheel(surface, { deltaY: 100 })
    expect(onViewportChange).toHaveBeenCalledTimes(before)
    surface.classList.remove('skip-wheel')
    fireEvent.keyDown(window, { key: 'z' })
    fireEvent.wheel(surface, { deltaY: -100, clientX: 150, clientY: 100 })
    fireEvent.keyUp(window, { key: 'z' })
    expect(onViewportChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ zoom: expect.any(Number) }),
    )
  })

  it('respects selectable, draggable, drag-handle, and nodrag boundaries', () => {
    const { props, rerender } = renderCanvas({
      isNodeSelectable: () => false,
      isNodeDraggable: () => false,
    })
    const body = screen.getByRole('button', { name: 'Select Trigger node' })
    fireEvent.pointerDown(body, {
      pointerId: 120,
      button: 0,
      clientX: 140,
      clientY: 120,
    })
    expect(props.onSelect).not.toHaveBeenCalled()

    rerender(
      <Canvas
        {...props}
        isNodeSelectable={() => true}
        isNodeDraggable={() => false}
      />,
    )
    fireEvent.pointerDown(body, {
      pointerId: 121,
      button: 0,
      clientX: 140,
      clientY: 120,
    })
    expect(props.onSelect).toHaveBeenCalledWith(['a'])
    fireEvent.pointerMove(
      screen.getByRole('button', { name: 'Canvas interaction surface' }),
      { pointerId: 121, clientX: 180, clientY: 160 },
    )
    expect(props.onChange).not.toHaveBeenCalled()

    rerender(
      <Canvas
        {...props}
        isNodeSelectable={() => true}
        isNodeDraggable={() => true}
        noDragClassName="stop-drag"
        getNodeDragHandle={() => '.grip'}
        renderNode={() => (
          <div>
            <span className="stop-drag">Stop</span>
            <span className="grip">Grip</span>
          </div>
        )}
      />,
    )
    vi.mocked(props.onChange).mockClear()
    fireEvent.pointerDown(screen.getAllByText('Stop')[0], {
      pointerId: 122,
      button: 0,
      clientX: 140,
      clientY: 120,
    })
    fireEvent.pointerMove(
      screen.getByRole('button', { name: 'Canvas interaction surface' }),
      { pointerId: 122, clientX: 180, clientY: 160 },
    )
    expect(props.onChange).not.toHaveBeenCalled()
    fireEvent.pointerDown(screen.getAllByText('Grip')[0], {
      pointerId: 123,
      button: 0,
      clientX: 140,
      clientY: 120,
    })
    fireEvent.pointerMove(
      screen.getByRole('button', { name: 'Canvas interaction surface' }),
      { pointerId: 123, clientX: 180, clientY: 160 },
    )
    expect(props.onChange).toHaveBeenCalled()
  })

  it('applies pane thresholds and auto-pans at opposing canvas edges', () => {
    const onViewportChange = vi.fn()
    const { container } = renderCanvas({
      panOnDrag: true,
      selectionOnDrag: false,
      paneDragThreshold: 10,
      autoPanOnNodeDrag: true,
      autoPanSpeed: 12,
      onViewportChange,
    })
    const canvas = container.querySelector('.flow-canvas')!
    Object.defineProperties(canvas, {
      clientWidth: { configurable: true, value: 400 },
      clientHeight: { configurable: true, value: 300 },
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(surface, {
      pointerId: 130,
      button: 0,
      clientX: 100,
      clientY: 100,
    })
    const before = onViewportChange.mock.calls.length
    fireEvent.pointerMove(surface, {
      pointerId: 130,
      clientX: 105,
      clientY: 105,
    })
    expect(onViewportChange).toHaveBeenCalledTimes(before)
    fireEvent.pointerMove(surface, {
      pointerId: 130,
      clientX: 120,
      clientY: 120,
    })
    expect(onViewportChange).toHaveBeenCalled()
    fireEvent.pointerUp(surface, { pointerId: 130, clientX: 120, clientY: 120 })

    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Select Trigger node' }),
      {
        pointerId: 131,
        button: 0,
        clientX: 140,
        clientY: 120,
      },
    )
    fireEvent.pointerMove(surface, { pointerId: 131, clientX: 2, clientY: 2 })
    fireEvent.pointerMove(surface, {
      pointerId: 131,
      clientX: 398,
      clientY: 298,
    })
    expect(onViewportChange.mock.calls.length).toBeGreaterThan(before)
  })

  it('releases the zoom modifier when the window loses focus before keyup', () => {
    const onViewportChange = vi.fn()
    renderCanvas({
      zoomOnScroll: false,
      zoomActivationKeyCode: 'z',
      onViewportChange,
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.keyDown(window, { key: 'z' })
    fireEvent.wheel(surface, { deltaY: -100 })
    expect(onViewportChange).toHaveBeenCalled()
    onViewportChange.mockClear()
    fireEvent.blur(window)
    fireEvent.wheel(surface, { deltaY: -100 })
    expect(onViewportChange).not.toHaveBeenCalled()
  })

  it('prevents space scrolling while freehand mode owns the focused canvas', () => {
    renderCanvas({ freehandEdges: true })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    surface.focus()
    const event = new KeyboardEvent('keydown', {
      key: ' ',
      code: 'Space',
      bubbles: true,
      cancelable: true,
    })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    window.dispatchEvent(
      new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true }),
    )
  })
})
