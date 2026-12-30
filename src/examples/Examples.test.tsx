import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Examples from './Gallery'

describe('Examples', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/examples')
  })

  it('searches and opens distinct examples', () => {
    render(<Examples />)
    expect(
      screen.getByRole('heading', { name: 'Reactive Data Pipeline' }),
    ).toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Find an example' }), {
      target: { value: 'schema' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Schema Table Nodes/ }))
    expect(
      screen.getByRole('heading', { name: 'Schema Table Nodes' }),
    ).toBeInTheDocument()
    expect(screen.getByText('user_id · uuid · FK')).toBeInTheDocument()
  })

  it('computes text from connected nodes and updates when a connection is removed', async () => {
    render(<Examples />)
    expect(screen.getByLabelText('Result value')).toHaveTextContent(
      'HELLO world',
    )
    fireEvent.change(screen.getByRole('textbox', { name: 'First text' }), {
      target: { value: 'signal' },
    })
    expect(screen.getByLabelText('Result value')).toHaveTextContent(
      'SIGNAL world',
    )
    const edge = screen.getByRole('group', {
      name: 'Edge from ending to result',
    })
    fireEvent.keyDown(edge, { key: 'Backspace' })
    await screen.findByText('SIGNAL', {
      selector: 'output[aria-label="Result value"]',
    })
  })

  it('navigates the slideshow', () => {
    render(<Examples />)
    fireEvent.click(screen.getByRole('button', { name: /Slide Deck Flow/ }))
    expect(
      screen.getByRole('heading', { name: 'Map the opportunity' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(
      screen.getByRole('heading', { name: 'Choose a direction' }),
    ).toBeInTheDocument()
  })

  it('validates real handle connections before adding them', async () => {
    const user = userEvent.setup()
    render(<Examples />)
    fireEvent.click(
      screen.getByRole('button', { name: /Graph Rule Validation/ }),
    )
    await user.click(screen.getByRole('button', { name: 'Connect from Clean' }))
    await user.click(screen.getByRole('button', { name: 'Connect to Publish' }))
    expect(screen.getByText('Connection accepted.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Connect from Clean' }))
    await user.click(screen.getByRole('button', { name: 'Connect to Publish' }))
    expect(
      screen.getByText('That connection already exists.'),
    ).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('From'), {
      target: { value: 'publish' },
    })
    fireEvent.change(screen.getByLabelText('To'), {
      target: { value: 'ingest' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Validate connection' }))
    expect(screen.getByText(/would create a cycle/)).toBeInTheDocument()
  })

  it('connects database columns through their named handles', async () => {
    const user = userEvent.setup()
    render(<Examples />)
    fireEvent.click(screen.getByRole('button', { name: /Schema Table Nodes/ }))
    const source = screen.getByRole('button', {
      name: 'Connect from users.email · text',
    })
    const target = screen.getByRole('button', {
      name: 'Connect to products.name · text',
    })
    expect(
      screen.getByRole('button', {
        name: 'Connect to orders.user_id · uuid · FK',
      }),
    ).toHaveAttribute('data-connected', 'true')
    expect(source).toHaveClass('ff-connector')
    expect(source).toHaveAttribute('data-connected', 'false')
    await user.click(source)
    await user.click(target)
    expect(screen.getByText('column relation')).toBeInTheDocument()
    expect(source).toHaveAttribute('data-connected', 'true')
    expect(target).toHaveAttribute('data-connected', 'true')
  })

  it('creates a destination when a connection is dropped', () => {
    render(<Examples />)
    fireEvent.click(screen.getByRole('button', { name: /Drop-to-Create Node/ }))
    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Connect from Start here' }),
      { pointerId: 20, clientX: 140, clientY: 224 },
    )
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerMove(surface, {
      pointerId: 20,
      clientX: 420,
      clientY: 224,
    })
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: vi.fn(() => surface),
    })
    try {
      fireEvent.pointerUp(surface, {
        pointerId: 20,
        clientX: 420,
        clientY: 224,
      })
      expect(
        screen.getByLabelText('Created on drop 1 node'),
      ).toBeInTheDocument()
    } finally {
      Reflect.deleteProperty(document, 'elementFromPoint')
    }
  })

  it('does not create nodes on cancellation, over a node body, or on target handles', () => {
    const { container } = render(<Examples initialExample="edge-drop" />)
    const source = screen.getByRole('button', {
      name: 'Connect from Second node',
    })
    const target = screen.getByRole('button', {
      name: 'Connect to Start here',
    })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    const at = vi.fn<() => Element>(() => surface)
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: at,
    })
    function gesture(element: Element, end: 'pointerUp' | 'pointerCancel') {
      at.mockReturnValue(element)
      fireEvent.pointerDown(source, {
        pointerId: 7,
        clientX: 490,
        clientY: 122,
      })
      fireEvent.pointerMove(surface, {
        pointerId: 7,
        clientX: 20,
        clientY: 315,
      })
      fireEvent[end](surface, { pointerId: 7, clientX: 20, clientY: 315 })
    }
    try {
      gesture(surface, 'pointerCancel')
      gesture(
        screen.getByRole('group', { name: 'Start here node' }),
        'pointerUp',
      )
      expect(
        container.querySelectorAll('.flow-canvas__edges .freeflow__edge'),
      ).toHaveLength(0)
      gesture(target, 'pointerUp')
      gesture(target, 'pointerUp')
      const edges = container.querySelectorAll(
        '.flow-canvas__edges .freeflow__edge-path',
      )
      expect(edges).toHaveLength(1)
      expect(edges[0]).toHaveAttribute(
        'd',
        expect.stringMatching(/^M 490 122 /),
      )
      expect(
        screen.queryByLabelText('Created on drop 1 node'),
      ).not.toBeInTheDocument()
    } finally {
      Reflect.deleteProperty(document, 'elementFromPoint')
    }
  })

  it('moves visible tokens over data-driven edges', () => {
    render(<Examples />)
    fireEvent.click(screen.getByRole('button', { name: /Animated Data Links/ }))
    fireEvent.change(screen.getByLabelText('Animation technique'), {
      target: { value: 'traffic' },
    })
    const graph = screen.getByLabelText('Live service traffic')
    expect(graph.querySelectorAll('animateMotion')).toHaveLength(4)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Animate traffic' }))
    expect(graph.querySelectorAll('animateMotion')).toHaveLength(0)
  })

  it('cancels the node animation when switching techniques', () => {
    const cancel = vi.fn()
    const animate = vi.fn(() => ({ cancel }))
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      value: animate,
    })
    try {
      const { container, unmount } = render(
        <Examples initialExample="data-edges" />,
      )
      const technique = screen.getByLabelText('Animation technique')
      expect(
        container.querySelector('.freeflow__edge-path--animated'),
      ).toBeInTheDocument()

      fireEvent.change(technique, { target: { value: 'svgMotion' } })
      const hit = container.querySelector('.flow-edge__hit')
      expect(container.querySelector('animateMotion')).toHaveAttribute(
        'path',
        hit?.getAttribute('d'),
      )
      expect(animate).not.toHaveBeenCalled()

      fireEvent.change(technique, { target: { value: 'nodeMotion' } })
      expect(animate).toHaveBeenCalledTimes(1)
      expect(container.querySelector('.animation-follower')).toHaveStyle({
        offsetPath: `path("${hit?.getAttribute('d')}")`,
      })
      fireEvent.change(technique, { target: { value: 'default' } })
      expect(cancel).toHaveBeenCalledTimes(1)
      expect(
        container.querySelector('.animation-follower'),
      ).not.toBeInTheDocument()

      fireEvent.change(technique, { target: { value: 'nodeMotion' } })
      unmount()
      expect(cancel).toHaveBeenCalledTimes(2)
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, 'animate')
    }
  })

  it('opens an initial example and selects another without changing the address', () => {
    const originalUrl = location.href
    render(<Examples initialExample="temporary" />)
    expect(
      screen.getByRole('heading', { name: 'Draft Preview Links' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Example directory' }))
    fireEvent.click(screen.getByRole('link', { name: /Nested Subgraphs/ }))
    expect(
      screen.getByRole('heading', { name: 'Nested Subgraphs' }),
    ).toBeInTheDocument()
    expect(location.href).toBe(originalUrl)
  })

  it('passes catalog links to the parent as logical paths', () => {
    const originalUrl = location.href
    const onNavigate = vi.fn()
    render(<Examples onNavigate={onNavigate} />)
    fireEvent.click(screen.getByRole('button', { name: 'Example directory' }))
    for (const [name, path] of [
      [/Nested Subgraphs/, '/examples?example=subflow'],
      [/Canvas Overview/, '/examples/feature-overview'],
      [/Graph Clipboard/, '/examples?example=copy-paste'],
      [/^Freeflow$/, '/'],
    ] as const) {
      fireEvent.click(screen.getByRole('link', { name }))
      expect(onNavigate).toHaveBeenLastCalledWith(path)
    }
    expect(location.href).toBe(originalUrl)
  })

  it('changes the proximity threshold without creating committed edges', () => {
    render(<Examples />)
    fireEvent.click(
      screen.getByRole('button', { name: /Magnetic Auto-Connect/ }),
    )
    fireEvent.change(
      screen.getByRole('slider', { name: 'Connection distance' }),
      { target: { value: '500' } },
    )
    expect(
      screen.getByText(/0 proximity connections active/),
    ).toBeInTheDocument()
  })

  it('only commits proximity links after moving into range and releasing', () => {
    const { container } = render(<Examples initialExample="proximity" />)
    const beta = screen.getByRole('group', { name: 'Beta node' })
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    const move = (
      type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel',
      x: number,
      y: number,
    ) =>
      fireEvent[type](type === 'pointerDown' ? beta : surface, {
        pointerId: 3,
        clientX: x,
        clientY: y,
        button: 0,
      })
    const preview = () => container.querySelector('.proximity-candidate')
    move('pointerDown', 390, 95)
    move('pointerMove', 80, 95)
    expect(preview()).toHaveAttribute('stroke-dasharray', '2 5')
    move('pointerMove', 390, 95)
    expect(preview()).toBeNull()
    move('pointerMove', 80, 95)
    expect(preview()).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(preview()).toBeNull()
    move('pointerMove', 70, 95)
    expect(preview()).toBeNull()
    move('pointerUp', 70, 95)
    expect(
      screen.getByText(/0 proximity connections active/),
    ).toBeInTheDocument()

    move('pointerDown', 70, 95)
    move('pointerMove', 30, 95)
    expect(preview()).toBeInTheDocument()
    move('pointerCancel', 30, 95)
    expect(preview()).toBeNull()
    expect(
      screen.getByText(/0 proximity connections active/),
    ).toBeInTheDocument()

    move('pointerDown', 30, 95)
    move('pointerMove', 80, 95)
    move('pointerUp', 80, 95)
    expect(
      screen.getByText(/1 proximity connections active/),
    ).toBeInTheDocument()
    move('pointerDown', 80, 95)
    move('pointerMove', 30, 95)
    expect(preview()).toBeNull()
    move('pointerUp', 30, 95)
    expect(
      screen.getByText(/1 proximity connections active/),
    ).toBeInTheDocument()

    move('pointerDown', 30, 95)
    move('pointerMove', 390, 95)
    move('pointerUp', 390, 95)
    expect(
      screen.getByText(/1 proximity connections active/),
    ).toBeInTheDocument()
  })

  it('subscribes to preferred theme only in system mode and cleans up on unmount', () => {
    const media = Object.assign(new EventTarget(), { matches: false })
    const add = vi.spyOn(media, 'addEventListener')
    const remove = vi.spyOn(media, 'removeEventListener')
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => media),
    )
    try {
      const { container, unmount } = render(<Examples initialExample="dark" />)
      const mode = screen.getByLabelText('Color mode')
      const flow = container.querySelector('.freeflow')
      expect(flow).toHaveClass('dark')
      expect(add).not.toHaveBeenCalled()

      fireEvent.change(mode, { target: { value: 'system' } })
      expect(flow).toHaveClass('light')
      expect(add).toHaveBeenCalledTimes(1)
      act(() => {
        media.matches = true
        media.dispatchEvent(new Event('change'))
      })
      expect(flow).toHaveClass('dark')

      fireEvent.change(mode, { target: { value: 'light' } })
      expect(remove).toHaveBeenCalledWith('change', add.mock.calls[0][1])
      act(() => media.dispatchEvent(new Event('change')))
      expect(flow).toHaveClass('light')

      fireEvent.change(mode, { target: { value: 'system' } })
      expect(flow).toHaveClass('dark')
      unmount()
      expect(remove).toHaveBeenLastCalledWith('change', add.mock.calls[1][1])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('exercises node, viewport, styling, layout, and quality example groups', () => {
    render(<Examples />)
    fireEvent.click(
      screen.getByRole('button', { name: /Bridge on Node Removal/ }),
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete and reconnect' }),
    )
    expect(screen.queryByLabelText('Draft node')).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: /Semantic Level of Detail/ }),
    )
    fireEvent.change(screen.getByRole('slider', { name: 'Semantic zoom' }), {
      target: { value: '1.4' },
    })
    expect(
      screen.getAllByRole('button', { name: 'Open details' }),
    ).toHaveLength(3)

    fireEvent.click(screen.getByRole('button', { name: /Token Theme Editor/ }))
    fireEvent.change(screen.getByRole('slider', { name: 'Corner radius' }), {
      target: { value: '4' },
    })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Soft shadow' }))
    expect(screen.getAllByText('Reusable system layer')).toHaveLength(3)

    fireEvent.click(
      screen.getByRole('button', { name: /Graph Verification Lab/ }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Run graph checks' }))
    expect(screen.getByText('4/4 passed')).toBeInTheDocument()
  })
})
