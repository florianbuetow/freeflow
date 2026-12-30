import { PassThrough, Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import {
  CollaborationRooms,
  createCollaborationMiddleware,
} from './collaborationServer'
import {
  diffGraph,
  stampGraphPatch,
  type CollaborationStreamEvent,
} from './collaborationProtocol'
import type { Graph } from '../freeflow/canvas/model'

const initial: Graph = {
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
    {
      id: 'b',
      label: 'B',
      kind: 'output',
      x: 200,
      y: 0,
      width: 100,
      height: 60,
      color: '#eeeeee',
    },
  ],
  edges: [],
}

describe('collaboration rooms', () => {
  it('gives late joiners the current room snapshot', () => {
    const rooms = new CollaborationRooms()
    rooms.join('launch-room', initial)
    const changed = {
      ...initial,
      nodes: initial.nodes.map((node) =>
        node.id === 'a' ? { ...node, label: 'Updated' } : node,
      ),
    }
    rooms.apply('launch-room', 'client-a', 0, diffGraph(initial, changed))
    const lateJoin = rooms.join('launch-room', { nodes: [], edges: [] })
    expect(lateJoin).toEqual({ version: 1, graph: changed, clock: 0 })
  })

  it('merges concurrent stale-version edits to separate entities', () => {
    const rooms = new CollaborationRooms()
    rooms.join('team-room', initial)
    const moveA = {
      ...initial,
      nodes: initial.nodes.map((node) =>
        node.id === 'a' ? { ...node, x: 40 } : node,
      ),
    }
    const renameB = {
      ...initial,
      nodes: initial.nodes.map((node) =>
        node.id === 'b' ? { ...node, label: 'Renamed' } : node,
      ),
    }
    rooms.apply('team-room', 'client-a', 0, diffGraph(initial, moveA))
    const result = rooms.apply(
      'team-room',
      'client-b',
      0,
      diffGraph(initial, renameB),
    )
    expect(result.version).toBe(2)
    expect(result.graph.nodes.find((node) => node.id === 'a')?.x).toBe(40)
    expect(result.graph.nodes.find((node) => node.id === 'b')?.label).toBe(
      'Renamed',
    )
  })

  it('broadcasts sender echoes and replays missed events in order', () => {
    const rooms = new CollaborationRooms()
    rooms.join('echo-room', initial)
    const first = {
      ...initial,
      nodes: initial.nodes.map((node) => ({ ...node, y: 10 })),
    }
    rooms.apply('echo-room', 'sender', 0, diffGraph(initial, first))
    const listener = vi.fn<(event: CollaborationStreamEvent) => void>()
    const unsubscribe = rooms.subscribe('echo-room', 0, listener)
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ version: 1, clientId: 'sender' }),
    )
    rooms.apply('echo-room', 'other', 1, diffGraph(first, initial))
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ version: 2, clientId: 'other' }),
    )
    unsubscribe()
    rooms.apply('echo-room', 'sender', 2, diffGraph(initial, first))
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('does not version empty changes and rejects impossible future bases', () => {
    const rooms = new CollaborationRooms()
    rooms.join('version-room', initial)
    const empty = diffGraph(initial, initial)
    expect(rooms.apply('version-room', 'sender', 0, empty).version).toBe(0)
    expect(() => rooms.apply('version-room', 'sender', 1, empty)).toThrow(
      /ahead/,
    )
    expect(() => rooms.apply('version-room', 'sender', -1, empty)).toThrow(
      /non-negative/,
    )
    expect(() =>
      rooms.apply('version-room', 'sender', 0, empty, 'invalid mutation'),
    ).toThrow(/Invalid client id/)
  })

  it('compacts replay and mutation history and sends a snapshot to lagging clients', () => {
    let now = 10
    const rooms = new CollaborationRooms({
      maximumRooms: 2,
      maximumEventsPerRoom: 2,
      maximumMutationsPerRoom: 2,
      maximumVersionEntriesPerRoom: 20,
      maximumListenersPerRoom: 2,
      roomIdleMilliseconds: 100,
      now: () => now,
    })
    rooms.join('compact-room', initial)
    let graph = initial
    for (let version = 1; version <= 4; version += 1) {
      const next = {
        ...graph,
        nodes: [{ ...graph.nodes[0], x: version }, graph.nodes[1]],
      }
      rooms.apply(
        'compact-room',
        'client-a',
        version - 1,
        diffGraph(graph, next),
        `mutation-${version}`,
      )
      graph = next
    }
    const listener = vi.fn()
    const stopLagging = rooms.subscribe('compact-room', 0, listener)
    expect(listener).toHaveBeenCalledOnce()
    expect(listener).toHaveBeenCalledWith({
      type: 'snapshot',
      version: 4,
      graph,
      clock: 0,
    })

    const recent = vi.fn()
    const stopRecent = rooms.subscribe('compact-room', 2, recent)
    expect(recent.mock.calls.map(([event]) => event.version)).toEqual([3, 4])

    stopLagging()
    stopRecent()
    now = 111
    rooms.join('next-room', initial)
    expect(() =>
      rooms.apply('compact-room', 'client-a', 4, diffGraph(graph, graph)),
    ).toThrow('Unknown room')
  })

  it('bounds room and listener capacity while preserving active rooms', () => {
    const limits = {
      maximumRooms: 1,
      maximumEventsPerRoom: 2,
      maximumMutationsPerRoom: 2,
      maximumVersionEntriesPerRoom: 20,
      maximumListenersPerRoom: 1,
      roomIdleMilliseconds: 1_000,
      now: () => 1,
    }
    const rooms = new CollaborationRooms(limits)
    rooms.join('only-room', initial)
    const unsubscribe = rooms.subscribe('only-room', 0, vi.fn())
    expect(() => rooms.subscribe('only-room', 0, vi.fn())).toThrow(
      'listener capacity',
    )
    expect(() => rooms.join('overflow-room', initial)).toThrow('room capacity')
    unsubscribe()
  })

  it('removes a broken listener without blocking room mutations', () => {
    const rooms = new CollaborationRooms()
    rooms.join('listener-room', initial)
    const listener = vi.fn(() => {
      throw new Error('Socket closed')
    })
    rooms.subscribe('listener-room', 0, listener)
    const changed = {
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 12 }, initial.nodes[1]],
    }
    expect(() =>
      rooms.apply('listener-room', 'client-a', 0, diffGraph(initial, changed)),
    ).not.toThrow()
    rooms.apply('listener-room', 'client-a', 1, diffGraph(changed, initial))
    expect(listener).toHaveBeenCalledOnce()
  })
})
it('preserves simultaneous edits to different fields of the same node and handles retries', () => {
  const rooms = new CollaborationRooms()
  rooms.join('shared', initial)
  const edit = (patch: Partial<Graph['nodes'][number]>) =>
    diffGraph(initial, {
      ...initial,
      nodes: [{ ...initial.nodes[0], ...patch }, initial.nodes[1]],
    })
  rooms.apply('shared', 'peer1', 0, edit({ x: 100 }), 'move1')
  rooms.apply('shared', 'peer2', 0, edit({ label: 'New' }), 'rename1')
  const latest = rooms.apply('shared', 'peer1', 0, edit({ x: 100 }), 'move1')
  expect(latest.version).toBe(2)
  expect(latest.graph.nodes[0]).toMatchObject({ x: 100, label: 'New' })
})

it('converges concurrent same-field offline edits regardless of reconnect order', () => {
  const rename = (label: string, clientId: string) =>
    stampGraphPatch(
      diffGraph(initial, {
        ...initial,
        nodes: [{ ...initial.nodes[0], label }, initial.nodes[1]],
      }),
      { counter: 1, clientId },
    )
  const applyOrder = (roomId: string, order: string[]) => {
    const rooms = new CollaborationRooms()
    rooms.join(roomId, initial)
    for (const clientId of order) {
      rooms.apply(
        roomId,
        clientId,
        0,
        rename(clientId === 'client-a' ? 'Alpha' : 'Beta', clientId),
        `mutation-${clientId}`,
      )
    }
    return rooms.join(roomId, initial)
  }
  const first = applyOrder('order-one', ['client-a', 'client-b'])
  const second = applyOrder('order-two', ['client-b', 'client-a'])
  expect(first.graph).toEqual(second.graph)
  expect(first.graph.nodes[0].label).toBe('Beta')
  expect(first.clock).toBe(1)

  const rooms = new CollaborationRooms()
  rooms.join('event-order', initial)
  rooms.apply('event-order', 'client-b', 0, rename('Beta', 'client-b'))
  const events = vi.fn()
  rooms.subscribe('event-order', 1, events)
  rooms.apply('event-order', 'client-a', 0, rename('Alpha', 'client-a'))
  expect(events).toHaveBeenCalledWith(
    expect.objectContaining({
      patch: expect.objectContaining({
        nodes: expect.objectContaining({ upsert: [] }),
      }),
    }),
  )
})

it('merges concurrent different-field versioned edits', () => {
  const rooms = new CollaborationRooms()
  rooms.join('field-room', initial)
  const moved = stampGraphPatch(
    diffGraph(initial, {
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 42 }, initial.nodes[1]],
    }),
    { counter: 1, clientId: 'client-z' },
  )
  const renamed = stampGraphPatch(
    diffGraph(initial, {
      ...initial,
      nodes: [{ ...initial.nodes[0], label: 'Concurrent' }, initial.nodes[1]],
    }),
    { counter: 1, clientId: 'client-a' },
  )
  rooms.apply('field-room', 'client-z', 0, moved)
  const result = rooms.apply('field-room', 'client-a', 0, renamed)
  expect(result.graph.nodes[0]).toMatchObject({ x: 42, label: 'Concurrent' })
})

describe('collaboration HTTP middleware', () => {
  it('joins, mutates, rejects invalid requests, and falls through other routes', async () => {
    const rooms = new CollaborationRooms()
    const middleware = createCollaborationMiddleware(rooms)
    const joined = await invoke(
      middleware,
      'POST',
      '/api/collaboration/http-room/join',
      { clientId: 'client-a', graph: initial },
    )
    expect(joined.status).toBe(200)
    expect(JSON.parse(joined.body)).toEqual({
      version: 0,
      graph: initial,
      clock: 0,
    })

    const renamed = {
      ...initial,
      nodes: [{ ...initial.nodes[0], label: 'HTTP rename' }, initial.nodes[1]],
    }
    const changed = await invoke(
      middleware,
      'POST',
      '/api/collaboration/http-room/changes',
      {
        clientId: 'client-a',
        mutationId: 'mutation-a',
        baseVersion: 0,
        patch: diffGraph(initial, renamed),
      },
    )
    expect(JSON.parse(changed.body)).toEqual({
      version: 1,
      graph: renamed,
      clock: 0,
    })

    const wrongMethod = await invoke(
      middleware,
      'GET',
      '/api/collaboration/http-room/join',
    )
    expect(wrongMethod.status).toBe(400)
    expect(wrongMethod.body).toContain('join requires POST')

    const badJson = await invokeRaw(
      middleware,
      'POST',
      '/api/collaboration/http-room/join',
      '{',
    )
    expect(badJson.status).toBe(400)
    expect(badJson.body).toContain('not valid JSON')

    const next = vi.fn()
    middleware(request('GET', '/not-collaboration'), response().value, next)
    expect(next).toHaveBeenCalledOnce()
  })

  it('replays subscriptions with SSE ids and honors Last-Event-ID', async () => {
    const rooms = new CollaborationRooms()
    rooms.join('sse-room', initial)
    const first = {
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 10 }, initial.nodes[1]],
    }
    const second = {
      ...first,
      nodes: [{ ...first.nodes[0], label: 'Second' }, first.nodes[1]],
    }
    rooms.apply('sse-room', 'client-a', 0, diffGraph(initial, first))
    rooms.apply('sse-room', 'client-b', 1, diffGraph(first, second))
    const middleware = createCollaborationMiddleware(rooms)
    const stream = new PassThrough() as unknown as IncomingMessage
    stream.method = 'GET'
    stream.url = '/api/collaboration/sse-room/events?since=0'
    stream.headers = { 'last-event-id': '1' }
    const outgoing = response()
    middleware(stream, outgoing.value, vi.fn())
    await vi.waitFor(() => expect(outgoing.text()).toContain('id: 2'))
    expect(outgoing.text()).not.toContain('id: 1\n')
    expect(outgoing.status()).toBe(200)
    stream.emit('close')
  })

  it('streams a canonical snapshot when Last-Event-ID predates retained history', async () => {
    const rooms = new CollaborationRooms({
      maximumRooms: 2,
      maximumEventsPerRoom: 1,
      maximumMutationsPerRoom: 2,
      maximumVersionEntriesPerRoom: 20,
      maximumListenersPerRoom: 2,
      roomIdleMilliseconds: 1_000,
      now: () => 1,
    })
    rooms.join('snapshot-room', initial)
    const first = {
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 10 }, initial.nodes[1]],
    }
    const second = {
      ...first,
      nodes: [{ ...first.nodes[0], x: 20 }, first.nodes[1]],
    }
    rooms.apply('snapshot-room', 'client-a', 0, diffGraph(initial, first))
    rooms.apply('snapshot-room', 'client-a', 1, diffGraph(first, second))
    const middleware = createCollaborationMiddleware(rooms)
    const stream = new PassThrough() as unknown as IncomingMessage
    stream.method = 'GET'
    stream.url = '/api/collaboration/snapshot-room/events?since=0'
    stream.headers = {}
    const outgoing = response()
    middleware(stream, outgoing.value, vi.fn())
    await vi.waitFor(() =>
      expect(outgoing.text()).toContain('"type":"snapshot"'),
    )
    expect(outgoing.text()).toContain('"version":2')
    expect(outgoing.text()).toContain('"x":20')
    stream.emit('close')
  })

  it('returns service unavailable when collaboration capacity is exhausted', async () => {
    const rooms = new CollaborationRooms({
      maximumRooms: 1,
      maximumEventsPerRoom: 1,
      maximumMutationsPerRoom: 1,
      maximumVersionEntriesPerRoom: 20,
      maximumListenersPerRoom: 1,
      roomIdleMilliseconds: 1_000,
      now: () => 1,
    })
    const middleware = createCollaborationMiddleware(rooms)
    await invoke(middleware, 'POST', '/api/collaboration/one/join', {
      clientId: 'client-a',
      graph: initial,
    })
    const overloaded = await invoke(
      middleware,
      'POST',
      '/api/collaboration/two/join',
      { clientId: 'client-b', graph: initial },
    )
    expect(overloaded.status).toBe(503)
    expect(overloaded.body).toContain('room capacity')
  })
})

type Middleware = ReturnType<typeof createCollaborationMiddleware>

async function invoke(
  middleware: Middleware,
  method: string,
  url: string,
  body?: unknown,
) {
  return invokeRaw(
    middleware,
    method,
    url,
    body === undefined ? '' : JSON.stringify(body),
  )
}

async function invokeRaw(
  middleware: Middleware,
  method: string,
  url: string,
  body: string,
) {
  const outgoing = response()
  middleware(request(method, url, body), outgoing.value, vi.fn())
  await outgoing.done
  return { status: outgoing.status(), body: outgoing.text() }
}

function request(method: string, url: string, body = ''): IncomingMessage {
  const incoming = Readable.from(
    body ? [body] : [],
  ) as unknown as IncomingMessage
  incoming.method = method
  incoming.url = url
  incoming.headers = {}
  return incoming
}

function response() {
  let status = 0
  let body = ''
  let finish: (() => void) | undefined
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  const responseValue = {
    headersSent: false,
    writeHead(nextStatus: number) {
      status = nextStatus
      responseValue.headersSent = true
      return responseValue
    },
    write(chunk: string) {
      body += chunk
      return true
    },
    end(chunk?: string) {
      if (chunk) body += chunk
      finish?.()
      return responseValue
    },
  }
  const value = responseValue as unknown as ServerResponse
  return { value, done, status: () => status, text: () => body }
}
