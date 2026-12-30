import { beforeEach, describe, expect, it, vi } from 'vitest'
import { diffGraph } from './collaborationProtocol'
import type { Graph } from '../freeflow/canvas/model'
import { RoomClient, type RoomStatus } from './roomClient'

const initial: Graph = {
  nodes: [
    {
      id: 'a',
      label: 'Alpha',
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
  onmessage: ((event: MessageEvent<string>) => void) | null = null
  readonly close = vi.fn()

  constructor(url: string) {
    this.url = url
    FakeEventSource.instances.push(this)
  }
}

function response(version: number, graph: Graph, status = 200): Response {
  return new Response(
    JSON.stringify(status === 200 ? { version, graph } : { error: 'Rejected' }),
    { status, headers: { 'Content-Type': 'application/json' } },
  )
}

function event(version: number, clientId: string, before: Graph, after: Graph) {
  return new MessageEvent('message', {
    data: JSON.stringify({
      version,
      clientId,
      patch: diffGraph(before, after),
    }),
  })
}

function snapshotEvent(version: number, graph: Graph) {
  return new MessageEvent('message', {
    data: JSON.stringify({ type: 'snapshot', version, graph }),
  })
}

describe('RoomClient', () => {
  beforeEach(() => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
  })

  it('keeps offline edits queued and flushes them after rejoining', async () => {
    const moved: Graph = {
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 120 }],
    }
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce(response(0, initial))
      .mockResolvedValueOnce(response(1, moved))
    vi.stubGlobal('fetch', fetchMock)
    const statuses: Array<[RoomStatus, string | undefined]> = []
    const client = new RoomClient(
      'offline-room',
      initial,
      vi.fn(),
      (status, error) => statuses.push([status, error]),
    )

    await client.join()
    client.change(moved)
    expect(statuses.at(-1)).toEqual(['reconnecting', 'Network unavailable'])

    await client.join()
    FakeEventSource.instances[0].onopen?.()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    const request = JSON.parse(String(fetchMock.mock.calls[2][1]?.body))
    expect(request.patch.nodes.fields.a).toEqual(['x'])
    expect(request.mutationId).toEqual(expect.any(String))
    expect(Object.values(request.patch.versions)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ counter: 1, clientId: request.clientId }),
      ]),
    )
    expect(statuses.at(-1)?.[0]).toBe('live')
    client.close()
  })

  it('coalesces repeated offline changes into one latest patch', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response(0, initial))
      .mockResolvedValueOnce(
        response(1, {
          ...initial,
          nodes: [{ ...initial.nodes[0], x: 20, label: 'Latest' }],
        }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const client = new RoomClient('coalesce-room', initial, vi.fn(), vi.fn())
    client.change({
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 20 }],
    })
    client.change({
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 20, label: 'Latest' }],
    })
    await client.join()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const request = JSON.parse(String(fetchMock.mock.calls[1][1]?.body))
    expect(request.patch.nodes.fields.a).toEqual(['label', 'x'])
    client.close()
  })

  it('projects a queued rename over a concurrent move to the same node', async () => {
    const moved: Graph = {
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 75 }],
    }
    const renamed: Graph = {
      ...initial,
      nodes: [{ ...initial.nodes[0], label: 'Renamed' }],
    }
    const merged: Graph = {
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 75, label: 'Renamed' }],
    }
    let resolveChange: ((value: Response) => void) | undefined
    const changeResponse = new Promise<Response>((resolve) => {
      resolveChange = resolve
    })
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response(0, initial))
      .mockReturnValueOnce(changeResponse)
    vi.stubGlobal('fetch', fetchMock)
    const update = vi.fn()
    const client = new RoomClient('merge-room', initial, update, vi.fn())
    await client.join()
    const events = FakeEventSource.instances[0]
    events.onopen?.()

    client.change(renamed)
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    events.onmessage?.(event(1, 'other-client', initial, moved))
    expect(update).toHaveBeenLastCalledWith(merged)

    resolveChange?.(response(2, merged))
    await changeResponse
    await vi.waitFor(() =>
      expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual(
        expect.objectContaining({ baseVersion: 0 }),
      ),
    )
    client.close()
  })

  it('rejects missing event versions and ignores stale closed streams', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(response(0, initial))),
    )
    const status = vi.fn()
    const client = new RoomClient('events-room', initial, vi.fn(), status)
    await client.join()
    const first = FakeEventSource.instances[0]
    first.onmessage?.(
      new MessageEvent('message', {
        data: JSON.stringify({
          version: 2,
          clientId: 'peer',
          patch: diffGraph(initial, initial),
        }),
      }),
    )
    expect(status).toHaveBeenLastCalledWith(
      'reconnecting',
      'Room event missing',
    )
    await client.join()
    expect(FakeEventSource.instances).toHaveLength(2)
    first.onmessage?.(event(1, 'peer', initial, initial))
    expect(status).toHaveBeenCalledTimes(1)
    client.close()
  })

  it('rebases queued offline edits over a compacted snapshot event', async () => {
    const remote: Graph = {
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 90 }],
    }
    const local: Graph = {
      ...initial,
      nodes: [{ ...initial.nodes[0], label: 'Offline rename' }],
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(response(0, initial))),
    )
    const update = vi.fn()
    const client = new RoomClient('snapshot-room', initial, update, vi.fn())
    await client.join()
    const stream = FakeEventSource.instances[0]
    client.change(local)
    stream.onmessage?.(snapshotEvent(20, remote))
    expect(update).toHaveBeenLastCalledWith({
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 90, label: 'Offline rename' }],
    })
    stream.onmessage?.(snapshotEvent(19, initial))
    expect(update).toHaveBeenLastCalledWith({
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 90, label: 'Offline rename' }],
    })
    client.close()
  })

  it('surfaces rejected room responses and stops retries after close', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(response(0, initial, 400))),
    )
    const status = vi.fn()
    const client = new RoomClient('rejected-room', initial, vi.fn(), status)
    await client.join()
    expect(status).toHaveBeenLastCalledWith('reconnecting', 'Rejected')
    client.close()
    await client.join()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('drops a 400-rejected conflicting edit instead of looping reconnects', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(0, initial))
      .mockResolvedValueOnce(response(0, initial, 400))
    vi.stubGlobal('fetch', fetchMock)
    const update = vi.fn()
    const status = vi.fn()
    const client = new RoomClient('conflict-room', initial, update, status)
    await client.join()
    FakeEventSource.instances[0].onopen?.()
    client.change({
      ...initial,
      nodes: [{ ...initial.nodes[0], label: 'Invalid local edit' }],
    })
    await vi.waitFor(() =>
      expect(status).toHaveBeenLastCalledWith('live', 'Rejected'),
    )
    expect(update).toHaveBeenLastCalledWith(initial)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    client.close()
  })
})
