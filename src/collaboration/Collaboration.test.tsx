import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Collaboration } from './Collaboration'
import type { Graph } from '../freeflow/canvas/model'

const graph: Graph = {
  nodes: [
    {
      id: 'a',
      label: 'A',
      kind: 'input',
      x: 0,
      y: 0,
      width: 100,
      height: 60,
      color: '#ffffff',
    },
  ],
  edges: [],
}

class FakeEventSource {
  static instances: FakeEventSource[] = []
  readonly url: string
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  onmessage: ((message: MessageEvent<string>) => void) | null = null

  constructor(url: string) {
    this.url = url
    FakeEventSource.instances.push(this)
  }

  close = vi.fn()
}

describe('Collaboration', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ version: 0, graph }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        ),
      ),
    )
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn(() => Promise.resolve()) },
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('creates a shared room link and reports the live connection', async () => {
    render(<Collaboration graph={graph} onChange={vi.fn()} />)
    expect(screen.getByText('Solo')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Share room' }))
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
    expect(location.pathname + location.search).toBe('/')
    const [, , , room] = FakeEventSource.instances[0].url.split('/')
    expect(room).toMatch(/^[a-zA-Z0-9_-]+$/)
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      `${location.origin}/rooms/native/${room}`,
    )
    FakeEventSource.instances[0].onopen?.()
    expect(await screen.findByText('Live')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Link copied' }),
    ).toBeInTheDocument()
  })

  it('loads the canonical snapshot when joining an existing room', async () => {
    const remote = {
      ...graph,
      nodes: [{ ...graph.nodes[0], label: 'Remote' }],
    }
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ version: 4, graph: remote }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const onChange = vi.fn()
    render(
      <Collaboration
        graph={graph}
        onChange={onChange}
        initialRoom="existing"
      />,
    )
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(remote))
    expect(FakeEventSource.instances[0].url).toBe(
      '/api/collaboration/existing/events?since=4',
    )
  })

  it('shows a selectable room URL when clipboard access fails', async () => {
    vi.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(
      new Error('Clipboard denied'),
    )
    render(<Collaboration graph={graph} onChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Share room' }))
    const link = await screen.findByRole('textbox', { name: 'Room link' })
    expect((link as HTMLInputElement).value).toMatch(
      /\/rooms\/native\/[a-zA-Z0-9_-]+$/,
    )
    link.focus()
    expect(link).toHaveFocus()
  })

  it('surfaces connection errors and closes the room on leave', async () => {
    window.history.replaceState(null, '', '/rooms/native/broken-room')
    const originalUrl = location.href
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Room rejected' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    render(
      <Collaboration
        graph={graph}
        onChange={vi.fn()}
        initialRoom="broken-room"
      />,
    )
    const state = await screen.findByText('Reconnecting')
    expect(state).toHaveAttribute('title', 'Room rejected')
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
    expect(screen.getByText('Solo')).toBeInTheDocument()
    expect(location.href).toBe(originalUrl)
  })
})
