import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { exampleDownloads } from '../export/downloadCatalog'
import Examples from './Gallery'
import { exampleCatalog } from './inventory'

function open(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
}

function setSvgBounds(svg: Element) {
  Object.defineProperty(svg, 'getScreenCTM', {
    configurable: true,
    value: () => ({ inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) }),
  })
}

describe('advanced examples', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/examples')
  })

  it('groups Freeflow examples by category with unique destinations', () => {
    expect(exampleCatalog.length).toBeGreaterThan(60)
    expect(
      exampleCatalog.some(
        (item) =>
          item.name === 'Batch Multi-Connect' &&
          item.category === 'Connections & Routing',
      ),
    ).toBe(true)
    expect(
      exampleCatalog.find((item) => item.name === 'Nested Subgraphs')?.category,
    ).toBe('Nodes, Shapes & Containers')
    expect(exampleCatalog.every((item) => item.route.length > 0)).toBe(true)
    expect(
      exampleCatalog.find((item) => item.name === 'Graph Clipboard')?.route,
    ).toBe('/examples?example=copy-paste')
    expect(
      exampleCatalog.some(
        (item) =>
          item.name === 'Multiplayer Sync' &&
          item.category === 'Validation & Editing',
      ),
    ).toBe(true)
  })

  it('draws many connection previews with a pointer gesture', () => {
    render(<Examples />)
    open(/Batch Multi-Connect/)
    const svg = screen.getByLabelText('Multi connection canvas')
    setSvgBounds(svg)
    const third = screen.getByText('Source three').closest('g')
    if (!third) throw new Error('Expected third source')
    fireEvent.click(third)
    expect(third).toHaveClass('active')
    fireEvent.click(third)
    expect(third).not.toHaveClass('active')
    const handle = svg.querySelector('.source-chip circle')
    if (!handle) throw new Error('Expected source handle')
    expect(handle).toHaveClass('ff-connector')
    expect(handle).toHaveAttribute('r', '4')
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 130, clientY: 100 })
    expect(svg.querySelectorAll('.advanced-edge.preview')).toHaveLength(2)
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 735, clientY: 250 })
    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 735, clientY: 250 })
    expect(svg.querySelectorAll('.advanced-edge.connected')).toHaveLength(2)
    expect(handle).toHaveAttribute('data-connected', 'true')
  })

  it('selects all three source nodes by dragging a selection box in multi connection line', () => {
    render(<Examples />)
    open(/Batch Multi-Connect/)
    const svg = screen.getByLabelText('Multi connection canvas')
    setSvgBounds(svg)
    fireEvent.pointerDown(svg, {
      pointerId: 1,
      button: 0,
      clientX: 20,
      clientY: 20,
    })
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 260, clientY: 460 })
    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 260, clientY: 460 })
    expect(svg.querySelectorAll('.source-chip.active')).toHaveLength(3)
  })

  it('rotates a node using its pointer handle', () => {
    render(<Examples />)
    open(/Free Rotation/)
    const svg = screen.getByLabelText('Rotatable node canvas')
    setSvgBounds(svg)
    const handle = svg.querySelector('.rotate-handle')
    if (!handle) throw new Error('Expected rotation handle')
    fireEvent.pointerDown(handle, { pointerId: 2, clientX: 450, clientY: 130 })
    fireEvent.pointerMove(svg, { pointerId: 2, clientX: 600, clientY: 250 })
    expect(svg.textContent).not.toContain('-8°')
  })

  it('edits markers and deletes an edge by dropping its endpoint', () => {
    render(<Examples />)
    open(/Link Inspector Workbench/)
    fireEvent.change(screen.getByLabelText('Edge marker'), {
      target: { value: 'dot' },
    })
    expect(screen.getByLabelText('Edge marker')).toHaveValue('dot')
    const svg = screen.getByLabelText('Edge toolbar canvas')
    setSvgBounds(svg)
    const endpoint = svg.querySelector('.work-edge circle')
    if (!endpoint) throw new Error('Expected edge endpoint')
    fireEvent.pointerDown(endpoint, { pointerId: 3 })
    fireEvent.pointerUp(svg, { pointerId: 3, clientX: 880, clientY: 480 })
    expect(svg.querySelectorAll('.work-edge')).toHaveLength(1)
  })

  it('renders the stress graph at a pointer-selected scale', () => {
    render(<Examples />)
    open(/Large Graph Benchmark/)
    fireEvent.change(screen.getByRole('slider', { name: 'Rendered nodes' }), {
      target: { value: '600' },
    })
    const svg = screen.getByLabelText('Stress test graph')
    expect(svg.querySelectorAll('circle')).toHaveLength(600)
  })

  it('updates, saves, restores, and themes nodes in the essentials lab', () => {
    render(<Examples />)
    open(/Core Interactions Lab/)
    fireEvent.change(screen.getByLabelText('Selected node label'), {
      target: { value: 'Updated node' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save snapshot' }))
    fireEvent.change(screen.getByLabelText('Selected node label'), {
      target: { value: 'Changed again' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
    expect(screen.getByLabelText('Updated node node')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Example theme'), {
      target: { value: 'dark' },
    })
    expect(screen.getByLabelText('Example theme')).toHaveValue('dark')
  })

  it.each(exampleDownloads)(
    'opens the %s example from its gallery selection',
    (id) => {
      render(<Examples initialExample={id} />)
      const nav = screen.getByRole('navigation', { name: 'Examples' }),
        active = nav.querySelector('button.active strong')
      expect(active).not.toBeNull()
      expect(
        screen.getByRole('heading', { name: active!.textContent!, level: 1 }),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('link', { name: 'Download project' }),
      ).toHaveAttribute('href', '/downloads/freeflow-' + id + '.zip')
    },
  )
  it('creates and promotes temporary edges with pointer gestures', () => {
    render(<Examples />)
    open(/Draft Preview Links/)
    const svg = screen.getByLabelText('Temporary edge canvas')
    setSvgBounds(svg)
    const handle = svg.querySelector('.collector circle')
    if (!handle) throw new Error('Expected temporary edge handle')
    expect(handle).toHaveAttribute('r', '4')
    fireEvent.pointerDown(handle, { pointerId: 7, clientX: 170, clientY: 250 })
    fireEvent.pointerMove(svg, { pointerId: 7, clientX: 620, clientY: 130 })
    fireEvent.pointerUp(svg, { pointerId: 7, clientX: 620, clientY: 130 })
    const ghost = svg.querySelector('.ghost')
    if (!ghost) throw new Error('Expected ghost endpoint')
    expect(ghost).not.toHaveClass('permanent')
    fireEvent.pointerDown(ghost, { pointerId: 8, clientX: 620, clientY: 130 })
    fireEvent.pointerMove(svg, { pointerId: 8, clientX: 760, clientY: 250 })
    fireEvent.pointerUp(svg, { pointerId: 8, clientX: 760, clientY: 250 })
    expect(svg.querySelector('.ghost')).toHaveClass('permanent')
    expect(svg.querySelector('.ghost')).toHaveAttribute(
      'data-connected',
      'true',
    )
  })

  it('drags only from the restricted node header', () => {
    render(<Examples />)
    open(/Header-Only Dragging/)
    const header = screen.getByText(/Drag from this header/)
    const article = header.closest('article')
    const surface = article?.parentElement
    if (!article || !surface) throw new Error('Expected draggable card')
    Object.defineProperty(article, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 330, top: 160 }),
    })
    Object.defineProperty(surface, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 0, top: 0 }),
    })
    fireEvent.pointerDown(header, { pointerId: 8, clientX: 350, clientY: 180 })
    fireEvent.pointerMove(surface, {
      pointerId: 8,
      clientX: 500,
      clientY: 300,
    })
    expect(article).toHaveStyle({ left: '480px', top: '280px' })
    fireEvent.pointerUp(surface, { pointerId: 8 })
    fireEvent.change(screen.getByLabelText('Draggable node title'), {
      target: { value: 'Text still editable' },
    })
    expect(screen.getByLabelText('Draggable node title')).toHaveValue(
      'Text still editable',
    )
  })

  it('switches hierarchy layouts without disabling node refinement', () => {
    render(<Examples />)
    open(/Multi-Port Hierarchy/)
    fireEvent.change(screen.getByRole('combobox', { name: /Layout/ }), {
      target: { value: 'vertical' },
    })
    expect(screen.getByRole('combobox', { name: /Layout/ })).toHaveValue(
      'vertical',
    )
    expect(screen.getByText('2 output ports')).toBeInTheDocument()
    expect(screen.getByText('2 input ports')).toBeInTheDocument()
  })

  it('updates floating intersections while nodes are pointer-dragged', () => {
    render(<Examples />)
    open(/Boundary Links & Intersections/)
    const svg = screen.getByLabelText('Floating edge canvas')
    setSvgBounds(svg)
    const blocker = svg.querySelectorAll('.advanced-node')[2]
    fireEvent.pointerDown(blocker, {
      pointerId: 10,
      clientX: 400,
      clientY: 70,
    })
    fireEvent.pointerMove(svg, {
      pointerId: 10,
      clientX: 400,
      clientY: 245,
    })
    expect(screen.getByText('intersects node')).toBeInTheDocument()
    fireEvent.pointerUp(svg, { pointerId: 10 })
    expect(screen.getByText('edge split by dropped node')).toBeInTheDocument()
  })

  it('moves the rotatable card body independently of its rotation handle', () => {
    render(<Examples />)
    open(/Free Rotation/)
    const svg = screen.getByLabelText('Rotatable node canvas')
    setSvgBounds(svg)
    const card = svg.querySelector('.rotatable-node rect')
    if (!card) throw new Error('Expected rotatable card')
    fireEvent.pointerDown(card, {
      pointerId: 11,
      clientX: 350,
      clientY: 190,
    })
    fireEvent.pointerMove(svg, {
      pointerId: 11,
      clientX: 500,
      clientY: 300,
    })
    fireEvent.pointerUp(svg, { pointerId: 11 })
    expect(svg.querySelector('.rotatable-node')).toHaveAttribute(
      'transform',
      expect.stringContaining('translate(490 290)'),
    )
  })

  it('supports edge toolbar selection, reversal, safe drops, and deletion', () => {
    render(<Examples />)
    open(/Link Inspector Workbench/)
    const svg = screen.getByLabelText('Edge toolbar canvas')
    setSvgBounds(svg)
    const workEdges = svg.querySelectorAll('.work-edge')
    fireEvent.click(workEdges[1])
    fireEvent.change(screen.getByLabelText('Edge label'), {
      target: { value: 'renamed result' },
    })
    expect(screen.getByText('renamed result')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reverse' }))
    const endpoint = svg.querySelectorAll('.work-edge circle')[1]
    expect(endpoint).toHaveAttribute('data-connected', 'true')
    expect(endpoint).toHaveAttribute('r', '4')
    expect(endpoint).not.toHaveAttribute('cx', '770')
    fireEvent.pointerDown(endpoint, { pointerId: 12 })
    fireEvent.pointerUp(svg, { pointerId: 12, clientX: 120, clientY: 120 })
    expect(svg.querySelectorAll('.work-edge')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(svg.querySelectorAll('.work-edge')).toHaveLength(1)
  })

  it('resolves a real overlap during collision dragging', () => {
    render(<Examples />)
    open(/Collision Avoidance/)
    const svg = screen.getByLabelText('Node collision canvas')
    setSvgBounds(svg)
    const nodes = svg.querySelectorAll('.advanced-node')
    fireEvent.pointerDown(nodes[0], {
      pointerId: 13,
      clientX: 100,
      clientY: 110,
    })
    fireEvent.pointerMove(svg, {
      pointerId: 13,
      clientX: 410,
      clientY: 150,
    })
    fireEvent.pointerUp(svg, { pointerId: 13 })
    expect(nodes[1].getAttribute('transform')).not.toBe('translate(390 130)')
  })

  it('records touch-style connection events and duplicates selected nodes', async () => {
    const user = userEvent.setup()
    render(<Examples />)
    open(/Core Interactions Lab/)
    await user.pointer([
      {
        keys: '[TouchA>]',
        target: screen.getByLabelText('Connect from Tap or drag me'),
      },
      { keys: '[/TouchA]' },
    ])
    await user.pointer([
      {
        keys: '[TouchA>]',
        target: screen.getByLabelText('Connect to Connect here'),
      },
      { keys: '[/TouchA]' },
    ])
    expect(screen.getByText('Connection completed')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }))
    expect(screen.getAllByLabelText(/Tap or drag me node/)).toHaveLength(4)
    fireEvent.change(screen.getByLabelText('Example theme'), {
      target: { value: 'turbo' },
    })
    expect(screen.getByLabelText('Example theme')).toHaveValue('turbo')
  })
})
