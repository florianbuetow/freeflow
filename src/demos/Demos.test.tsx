import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Gallery from '../examples/Gallery'
import Demos from './Demos'
import { YjsRoomClient } from '../collaboration/yjsRoomClient'

const originalUrl = window.location.href

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.history.replaceState({}, '', originalUrl)
})

describe('Demos', () => {
  it('starts the freehand board with a route and two editable landscape marks', () => {
    const { container } = render(<Gallery initialExample="freehand-draw" />)
    expect(screen.getByText('Trailhead')).toBeVisible()
    expect(screen.getByText('Lookout')).toBeVisible()
    expect(container.querySelectorAll('.flow-node__drawing path')).toHaveLength(
      2,
    )
    expect(container.querySelectorAll('.flow-edge')).toHaveLength(1)
  })

  it('uses the parent callback for gallery links and keeps local selections at the same address', () => {
    const onNavigate = vi.fn()
    render(<Gallery initialExample="copy-paste" onNavigate={onNavigate} />)
    expect(
      screen.getByRole('heading', { name: 'Graph Clipboard' }),
    ).toBeVisible()
    fireEvent.click(
      screen.getByRole('button', { name: /Collapsible Tree Branches/ }),
    )
    expect(
      screen.getByRole('heading', { name: 'Collapsible Tree Branches' }),
    ).toBeVisible()
    expect(location.href).toBe(originalUrl)
    expect(onNavigate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: 'Freeflow' }))
    expect(onNavigate).toHaveBeenLastCalledWith('/')
    expect(location.href).toBe(originalUrl)
  })

  it('creates and joins rooms without changing the address', async () => {
    const user = userEvent.setup()
    const connect = vi
      .spyOn(YjsRoomClient.prototype, 'join')
      .mockImplementation(() => undefined)
    const close = vi.spyOn(YjsRoomClient.prototype, 'close')
    render(<Gallery initialRoom="initial-room" />)
    expect(
      screen.getByRole('heading', { name: 'Multiplayer Sync' }),
    ).toBeVisible()
    expect(connect).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Copy room link' }))
    expect(await navigator.clipboard.readText()).toBe(
      `${location.origin}/rooms/yjs/initial-room`,
    )

    await user.click(screen.getByRole('button', { name: 'Create new flow' }))
    expect(close).toHaveBeenCalledTimes(1)
    expect(connect).toHaveBeenCalledTimes(2)
    await user.click(screen.getByRole('button', { name: 'Copy room link' }))
    expect(await navigator.clipboard.readText()).toMatch(
      /\/rooms\/yjs\/[0-9a-f-]{36}$/,
    )

    const join = screen.getByRole('button', { name: 'Join flow' })
    const input = screen.getByRole('textbox', { name: 'Room id or link' })
    expect(join).toBeDisabled()
    fireEvent.change(input, { target: { value: 'joining-room' } })
    await user.click(join)
    expect(close).toHaveBeenCalledTimes(2)
    expect(connect).toHaveBeenCalledTimes(3)
    await user.click(screen.getByRole('button', { name: 'Copy room link' }))
    expect(await navigator.clipboard.readText()).toBe(
      `${location.origin}/rooms/yjs/joining-room`,
    )
    expect(location.href).toBe(originalUrl)
  })

  it('opens a clean room link and accepts a pasted room link in the standalone project', async () => {
    const user = userEvent.setup()
    const connect = vi
      .spyOn(YjsRoomClient.prototype, 'join')
      .mockImplementation(() => undefined)
    window.history.replaceState(null, '', '/rooms/yjs/standalone')
    const roomUrl = location.href
    render(<Demos standaloneExample="collaborative" />)
    await user.click(screen.getByRole('button', { name: 'Copy room link' }))
    expect(await navigator.clipboard.readText()).toBe(roomUrl)

    const input = screen.getByRole('textbox', { name: 'Room id or link' })
    const join = screen.getByRole('button', { name: 'Join flow' })
    fireEvent.change(input, {
      target: { value: `${location.origin}/rooms/native/wrong-protocol` },
    })
    expect(join).toBeDisabled()
    const pastedLink = `${location.origin}/rooms/yjs/pasted-room`
    fireEvent.change(input, { target: { value: pastedLink } })
    await user.click(join)
    expect(connect).toHaveBeenCalledTimes(2)
    await user.click(screen.getByRole('button', { name: 'Copy room link' }))
    await waitFor(async () =>
      expect(await navigator.clipboard.readText()).toBe(pastedLink),
    )
    expect(location.href).toBe(roomUrl)
  })

  it('lists the graph projects together and expands a tree node', async () => {
    const user = userEvent.setup()
    const { container } = render(<Gallery initialExample="expand-collapse" />)

    expect(
      screen.getByRole('heading', { name: 'Examples' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('navigation').querySelectorAll('button'),
    ).toHaveLength(66)
    expect(
      screen.getByRole('link', { name: 'Workflow template (ZIP)' }),
    ).toHaveAttribute('href', '/downloads/freeflow-workflow.zip')
    expect(
      screen.getByRole('link', { name: 'AI workflow template (ZIP)' }),
    ).toHaveAttribute('href', '/downloads/freeflow-ai.zip')
    expect(container.querySelectorAll('.flow-node')).toHaveLength(6)

    await user.click(screen.getAllByRole('button', { name: 'Fold branch' })[0])
    expect(
      screen.getAllByRole('button', { name: 'Open branch' }),
    ).not.toHaveLength(0)
    await user.click(screen.getAllByRole('button', { name: 'Add child' })[0])
    expect(
      screen.getAllByRole('button', { name: 'Add child' }).length,
    ).toBeGreaterThan(1)
  })

  it('relayouts the visible tree when either spacing control changes', () => {
    render(<Gallery initialExample="expand-collapse" />)
    const root = screen.getByRole('group', { name: 'Root node' })
    const discovery = screen.getByRole('group', { name: 'Discovery node' })
    const beforeWidth = root.style.left
    const beforeHeight = discovery.style.top

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Tree width' }), {
      target: { value: '280' },
    })
    expect(root.style.left).not.toBe(beforeWidth)
    expect(discovery.style.top).toBe(beforeHeight)

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Tree height' }), {
      target: { value: '160' },
    })
    expect(discovery.style.top).not.toBe(beforeHeight)

    fireEvent.click(screen.getByRole('button', { name: 'Reset tree' }))
    expect(root.style.left).toBe(beforeWidth)
    expect(discovery.style.top).toBe(beforeHeight)
  })

  it('uses the direct example route and exposes auto-layout controls', async () => {
    const user = userEvent.setup()
    render(<Gallery initialExample="auto-layout" />)

    expect(
      screen.getByRole('heading', { name: 'One-Click Auto Arrange' }),
    ).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('algorithm'), 'elk')
    await user.selectOptions(
      screen.getByLabelText('direction'),
      'top-to-bottom',
    )
    await user.click(screen.getByRole('button', { name: 'Apply layout' }))
    expect(await screen.findByText('Arranged with ELK')).toBeInTheDocument()
  })

  it('ignores a stale asynchronous ELK result after switching to Dagre', async () => {
    render(<Gallery initialExample="auto-layout" />)
    const algorithm = screen.getByLabelText('algorithm')
    fireEvent.change(algorithm, { target: { value: 'elk' } })
    fireEvent.change(algorithm, { target: { value: 'dagre' } })
    expect(await screen.findByText('Arranged with Dagre')).toBeInTheDocument()
    expect(algorithm).toHaveValue('dagre')
  })

  it('runs interactive force steps from the direct force route', async () => {
    const user = userEvent.setup()
    render(<Gallery initialExample="force-layout" />)

    await user.click(screen.getByRole('button', { name: 'Step simulation' }))
    await user.click(screen.getByRole('button', { name: 'Relax graph' }))
    expect(screen.getByLabelText('Strength')).toBeInTheDocument()
  })

  it.each([
    'Motion Along Paths',
    'Geometric Shapes',
    'Obstacle-Aware Routing',
    'Waypoint Edge Editing',
    'Alignment Guides',
    'Multiplayer Sync',
    'Graph Clipboard',
    'Edit History',
    'Group Selected Cards',
    'Nested Group Drop',
    'Collapsible Tree Branches',
    'One-Click Auto Arrange',
    'Physics Force Simulation',
    'Incremental Tree Layout',
    'Ink Sketching',
    'Headless Image Rendering',
  ])('opens %s from the catalog', (name) => {
    render(<Gallery initialExample="expand-collapse" />)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(name) }))
    expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Download project' }),
    ).toHaveAttribute('href', expect.stringContaining('.zip'))
  })
  it('executes undo, redo, and server render responses', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Gallery initialExample="undo-redo" />)
    await user.click(
      screen.getByRole('button', { name: 'Canvas interaction surface' }),
    )
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await user.click(screen.getByRole('button', { name: 'Redo' }))
    unmount()

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            svg: '<svg/>',
            png: 'data:image/png;base64,iVBORw0KGgo=',
          }),
          { status: 200 },
        ),
      ),
    )
    render(<Gallery initialExample="server-image" />)
    expect(await screen.findByAltText('Server-rendered graph')).toHaveAttribute(
      'src',
      'data:image/png;base64,iVBORw0KGgo=',
    )
    expect(
      await screen.findByRole('link', { name: 'Download PNG' }),
    ).toHaveAttribute('href', 'data:image/png;base64,iVBORw0KGgo=')
  })

  it('adds a shape from the reusable palette and changes its color', async () => {
    const user = userEvent.setup()
    render(<Gallery initialExample="shapes" />)
    await user.click(screen.getByRole('button', { name: 'Add circle' }))
    fireEvent.dblClick(screen.getByText('New shape'))
    const added = screen.getByDisplayValue('New shape')
    fireEvent.change(added, { target: { value: 'Gate' } })
    expect(screen.getByDisplayValue('Gate')).toBe(added)
    const color = screen.getByLabelText('Shape color')
    fireEvent.change(color, { target: { value: '#ff0000' } })
    expect(screen.getByLabelText('Shape color')).toHaveValue('#ff0000')
    expect(
      screen.getByLabelText('Gate', { selector: 'svg' }).querySelector('path'),
    ).toHaveAttribute('fill', '#ff0000')
  })

  it('surfaces a failed server render without creating download links', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'renderer unavailable' }), {
          status: 500,
        }),
      ),
    )
    render(<Gallery initialExample="server-image" />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Server rendering failed',
    )
    expect(
      screen.queryByRole('link', { name: 'Download PNG' }),
    ).not.toBeInTheDocument()
  })
})
it('cuts, pastes and duplicates selected graph elements using keyboard shortcuts', async () => {
  const user = userEvent.setup()
  const { container } = render(<Gallery initialExample="copy-paste" />)
  await user.click(screen.getByRole('button', { name: 'Select Start node' }))
  fireEvent.keyDown(document.body, { key: 'x', ctrlKey: true })
  expect(container.querySelectorAll('.flow-node')).toHaveLength(3)
  fireEvent.keyDown(document.body, { key: 'v', ctrlKey: true })
  fireEvent.keyDown(document.body, { key: 'v', ctrlKey: true })
  const clones = Array.from(
    container.querySelectorAll<HTMLElement>('.flow-node'),
  ).filter((el) => el.textContent?.includes('Start'))
  expect(clones).toHaveLength(2)
  expect(clones[0].style.left).not.toBe(clones[1].style.left)
})
