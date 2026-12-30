import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import * as imageExport from './export/imageExport'

beforeEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
  Object.defineProperties(URL, {
    createObjectURL: {
      configurable: true,
      value: vi.fn(() => 'blob:preview'),
    },
    revokeObjectURL: { configurable: true, value: vi.fn() },
  })
})

function clipboard() {
  const buffer = new Map<string, string>()
  return {
    buffer,
    data: {
      setData: (key: string, value: string) => buffer.set(key, value),
      getData: (key: string) => buffer.get(key) ?? '',
    },
  }
}

describe('native feature previews', () => {
  it('renders a focused preview without generic editor navigation', () => {
    render(<App standaloneFeature="node-resizer" />)
    expect(screen.getByRole('heading', { name: 'Node resizer' })).toBeVisible()
    expect(screen.getByText('Example')).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Download project' }),
    ).toHaveAttribute('href', '/downloads/freeflow-node-resizer.zip')
    expect(screen.queryByText('Flow editor')).toBeNull()
    expect(screen.queryByRole('button', { name: 'File' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Layout' })).toBeNull()
  })

  it('keeps the custom-node library and inspector functional', async () => {
    const user = userEvent.setup()
    render(<App standaloneFeature="custom-nodes" />)
    await user.click(screen.getByRole('button', { name: /^ProcessPerform/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Label' }), {
      target: { value: 'Publish' },
    })
    expect(screen.getByText('Publish')).toBeVisible()
    expect(screen.getByText('6 nodes · 5 connections')).toBeVisible()
  })

  it('opens the requested whiteboard tool directly', () => {
    render(<App standaloneFeature="eraser" />)
    expect(screen.getByLabelText('erase surface')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Layout' })).toBeNull()
  })

  it('keeps save and restore controls scoped to that preview', async () => {
    const user = userEvent.setup()
    render(<App standaloneFeature="save-restore" />)
    expect(screen.getByRole('button', { name: 'Import JSON…' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Download' }))
    expect(screen.getByRole('button', { name: 'Download JSON' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Freeflow JSON' })).toBeVisible()
  })

  it('mounts collaboration only for the collaboration preview', () => {
    const first = render(<App standaloneFeature="context-menu" />)
    expect(screen.queryByRole('button', { name: 'Share room' })).toBeNull()
    first.unmount()
    render(<App standaloneFeature="collaboration" />)
    expect(screen.getByRole('button', { name: 'Share room' })).toBeVisible()
  })

  it('passes a native room to collaboration and navigates to examples via the parent', () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValue(new Promise(() => {}))
    const onNavigate = vi.fn()
    render(
      <App
        standaloneFeature="collaboration"
        initialRoom="native-room"
        onNavigate={onNavigate}
      />,
    )
    expect(fetch).toHaveBeenCalledWith(
      '/api/collaboration/native-room/join',
      expect.anything(),
    )
    expect(screen.getByRole('button', { name: 'Copy room link' })).toBeVisible()
    fireEvent.click(screen.getByRole('link', { name: 'Freeflow' }))
    expect(onNavigate).toHaveBeenCalledWith('/examples')
  })

  it('covers library, outline, selection, duplication and inspector removal', async () => {
    const user = userEvent.setup()
    render(<App standaloneFeature="feature-overview" />)
    await user.click(screen.getByRole('button', { name: /^ProcessPerform/ }))
    expect(screen.getByText('12 nodes · 6 connections')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Outline' }))
    await user.type(
      screen.getByRole('textbox', { name: 'Search nodes' }),
      'Verify build',
    )
    await user.click(screen.getByRole('button', { name: 'Verify build' }))
    await user.click(screen.getByRole('button', { name: 'Duplicate' }))
    expect(screen.getByText('13 nodes · 6 connections')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('12 nodes · 6 connections')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await user.click(screen.getByRole('button', { name: 'Redo' }))
  })

  it('handles keyboard selection, clipboard cut and fallback paste', () => {
    render(<App standaloneFeature="feature-overview" />)
    fireEvent.keyDown(document.body, { key: 'a', ctrlKey: true })
    const copy = clipboard()
    fireEvent.copy(document.body, { clipboardData: copy.data })
    expect(copy.buffer.get('text/plain')).toContain('Release brief')
    fireEvent.cut(document.body, { clipboardData: copy.data })
    expect(screen.getByText('3 nodes · 0 connections')).toBeVisible()
    fireEvent.paste(document.body, {
      clipboardData: { ...copy.data, getData: () => '' },
    })
    expect(screen.getByText('11 nodes · 6 connections')).toBeVisible()
    fireEvent.keyDown(document.body, { key: 'd', metaKey: true })
    expect(screen.getByText('19 nodes · 12 connections')).toBeVisible()
    fireEvent.keyDown(document.body, { key: 'Backspace' })
    expect(screen.getByText('11 nodes · 6 connections')).toBeVisible()
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    fireEvent.keyDown(document.body, {
      key: 'z',
      ctrlKey: true,
      shiftKey: true,
    })
    fireEvent.keyDown(document.body, { key: 'y', ctrlKey: true })
    fireEvent.keyDown(document.body, { key: 'h' })
    expect(screen.getByRole('button', { name: 'Pan tool' })).toHaveClass(
      'active',
    )
    fireEvent.keyDown(document.body, { key: 'v' })
    expect(screen.getByRole('button', { name: 'Select tool' })).toHaveClass(
      'active',
    )
  })

  it('guards keyboard and clipboard commands while editing or help is open', async () => {
    const user = userEvent.setup()
    render(<App standaloneFeature="feature-overview" />)
    await user.click(screen.getByRole('button', { name: /^ProcessPerform/ }))
    const label = screen.getByRole('textbox', { name: 'Label' })
    label.focus()
    fireEvent.keyDown(label, { key: 'a', ctrlKey: true })
    fireEvent.keyDown(label, { key: 'Delete' })
    fireEvent.copy(label, { clipboardData: clipboard().data })
    expect(screen.getByText('12 nodes · 6 connections')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.keyDown(dialog, { key: 'Delete' })
    fireEvent.paste(dialog, { clipboardData: clipboard().data })
    expect(screen.getByText('12 nodes · 6 connections')).toBeVisible()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
  })

  it('reports invalid clipboard documents and ignores empty paste buffers', () => {
    render(<App standaloneFeature="context-menu" />)
    fireEvent.paste(document.body, {
      clipboardData: { getData: () => '{invalid', setData: vi.fn() },
    })
    expect(screen.getByRole('alert')).toHaveTextContent(
      /JSON|position|invalid/i,
    )
    fireEvent.paste(document.body, {
      clipboardData: { getData: () => '', setData: vi.fn() },
    })
    expect(screen.getByText('5 nodes · 5 connections')).toBeVisible()
  })

  it('loads valid JSON with viewport and reports invalid file uploads', async () => {
    const user = userEvent.setup()
    const { container } = render(<App standaloneFeature="save-restore" />)
    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]')
    if (!input) throw new Error('Missing import input')
    const graph = {
      nodes: [
        {
          id: 'only',
          label: 'Imported',
          kind: 'process',
          color: '#334455',
          x: 10,
          y: 20,
          width: 120,
          height: 60,
          freeflow: { selected: true },
        },
      ],
      edges: [],
      viewport: { x: 12, y: 18, zoom: 0.8 },
    }
    await user.upload(
      input,
      new File([JSON.stringify(graph)], 'restored.json', {
        type: 'application/json',
      }),
    )
    expect(await screen.findByText('Imported')).toBeVisible()
    expect(screen.getByText('1 node · 0 connections')).toBeVisible()
    await user.upload(
      input,
      new File(['nope'], 'broken.json', { type: 'application/json' }),
    )
    expect(await screen.findByRole('alert')).toBeVisible()
    fireEvent.change(input, { target: { files: [] } })
  })

  it('downloads native, interchange and SVG documents', async () => {
    const capture = vi
      .spyOn(imageExport, 'exportRenderedSvg')
      .mockResolvedValue({
        svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
        bounds: { width: 1024, height: 768 },
      })
    const user = userEvent.setup()
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    render(<App standaloneFeature="save-restore" showDownload={false} />)
    expect(screen.queryByRole('link', { name: 'Download project' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Download' }))
    await user.click(screen.getByRole('button', { name: 'Download JSON' }))
    await user.click(screen.getByRole('button', { name: 'Download' }))
    await user.click(screen.getByRole('button', { name: 'Freeflow JSON' }))
    await user.click(screen.getByRole('button', { name: 'Download' }))
    await user.click(screen.getByRole('button', { name: 'Download SVG' }))
    expect(capture).toHaveBeenCalledWith(
      screen.getByRole('region', { name: 'Workflow canvas' }),
    )
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(3))
    expect(click).toHaveBeenCalledTimes(3)
  })

  it('switches among focused drawing tools and lasso modes', async () => {
    const user = userEvent.setup()
    const first = render(<App standaloneFeature="lasso" />)
    expect(screen.getByLabelText('lasso surface')).toBeVisible()
    await user.selectOptions(screen.getByLabelText('Selection'), 'full')
    await user.click(screen.getByRole('button', { name: 'Select tool' }))
    expect(screen.queryByLabelText('lasso surface')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Lasso selection' }))
    expect(screen.getByLabelText('lasso surface')).toBeVisible()
    first.unmount()
    render(<App standaloneFeature="rectangle" />)
    expect(screen.getByLabelText('rectangle surface')).toBeVisible()
  })

  it('restores a saved camera and toggles the mobile library and snap state', async () => {
    localStorage.setItem(
      'freeflow.example.drag-drop.viewport',
      JSON.stringify({ x: 10, y: 12, zoom: 0.75 }),
    )
    const user = userEvent.setup()
    render(<App standaloneFeature="drag-drop" />)
    await user.click(
      screen.getByRole('button', { name: 'Toggle node library' }),
    )
    await user.click(screen.getByRole('button', { name: 'Snap to grid' }))
    await user.click(screen.getByRole('button', { name: /^ProcessPerform/ }))
    expect(screen.getByText('6 nodes · 5 connections')).toBeVisible()
    fireEvent.pointerMove(
      screen.getByRole('region', { name: 'Workflow canvas' }),
      {
        clientX: 80,
        clientY: 100,
      },
    )
    fireEvent.pointerLeave(
      screen.getByRole('region', { name: 'Workflow canvas' }),
    )
  })
})
it('loads the overview fixture by default and preserves edited saved documents', async () => {
  const { getTemplate } = await import('./editor/templates')
  const graph = getTemplate('product-release')
  const key = 'freeflow.example.feature-overview.document'
  const first = render(<App standaloneFeature="feature-overview" />)
  expect(screen.getByText('11 nodes · 6 connections')).toBeVisible()
  first.unmount()
  graph.nodes[0].label = 'My saved start'
  localStorage.setItem(
    key,
    JSON.stringify({ title: 'Feature overview', graph }),
  )
  render(<App standaloneFeature="feature-overview" />)
  expect(screen.getByText('5 nodes · 5 connections')).toBeVisible()
  expect(screen.getByText('My saved start')).toBeVisible()
})
