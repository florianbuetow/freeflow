// @vitest-environment node
import { once } from 'node:events'
import { createServer } from 'node:http'
import { afterEach, expect, it, vi } from 'vitest'
import WebSocket from 'ws'
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { attachYjsRooms } from './yjsRoomServer'
import { YjsRoomClient } from './yjsRoomClient'
import type { Graph } from '../freeflow/canvas/model'

const cleanups: Array<() => void | Promise<void>> = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function fixture() {
  const server = createServer()
  const stop = attachYjsRooms(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  cleanups.push(async () => {
    stop()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })
  const address = server.address()
  if (!address || typeof address === 'string')
    throw new Error('Missing local server address')
  const origin = 'http://127.0.0.1:' + address.port
  const endpoint = 'ws://127.0.0.1:' + address.port + '/api/yjs'
  vi.stubGlobal('location', { href: origin })
  vi.stubGlobal('WebSocket', WebSocket)
  return { origin, endpoint, server }
}

function stock(endpoint: string, room: string) {
  const doc = new Y.Doc()
  const provider = new WebsocketProvider(endpoint, room, doc, {
    disableBc: true,
  })
  cleanups.push(() => {
    provider.destroy()
    doc.destroy()
  })
  return { doc, provider }
}

const node = {
  id: 'start',
  label: 'Start',
  kind: 'input',
  x: 10,
  y: 20,
  width: 100,
  height: 50,
  color: '#ffffff',
}
const graph: Graph = {
  nodes: [node, { ...node, id: 'end', label: 'End', x: 230 }],
  edges: [
    { id: 'line', source: 'start', target: 'end', type: 'step', label: '' },
  ],
}

it('shares graph edits and awareness and restores an idle room checkpoint', async () => {
  const { endpoint } = await fixture()
  const a = stock(endpoint, 'collaboration')
  const update = vi.fn()
  const status = vi.fn()
  const client = new YjsRoomClient('collaboration', graph, update, status)
  let clientClosed = false
  cleanups.push(() => {
    if (!clientClosed) client.close()
  })

  client.change({ ...graph, nodes: [{ ...node, x: 33 }, graph.nodes[1]] })
  client.join()
  await expect.poll(() => status.mock.calls).toContainEqual(['live'])
  const nodes = a.doc.getMap<Y.Map<unknown>>('nodes')
  const edges = a.doc.getMap<Y.Map<unknown>>('edges')
  await expect.poll(() => nodes.get('start')?.get('x')).toBe(33)

  a.doc.transact(() => {
    nodes.get('start')?.set('label', 'Changed from stock')
    nodes.delete('end')
  })
  await expect
    .poll(() => update.mock.lastCall?.[0])
    .toEqual({
      nodes: [{ ...node, x: 33, label: 'Changed from stock' }],
      edges: [],
    })
  const current: Graph = update.mock.lastCall?.[0]
  client.change(current)
  client.change({
    nodes: [
      { ...current.nodes[0], parentId: undefined, label: 'Changed locally' },
    ],
    edges: [],
  })
  await expect
    .poll(() => nodes.get('start')?.get('label'))
    .toBe('Changed locally')
  expect(edges.has('line')).toBe(true)

  const b = stock(endpoint, 'collaboration')
  await expect.poll(() => b.provider.synced).toBe(true)
  a.provider.awareness.setLocalStateField('name', 'Fixture participant')
  await expect
    .poll(() => b.provider.awareness.getStates().get(a.doc.clientID)?.name)
    .toBe('Fixture participant')
  a.provider.disconnect()
  await expect
    .poll(() => b.provider.awareness.getStates().has(a.doc.clientID))
    .toBe(false)

  const destroy = vi.spyOn(Y.Doc.prototype, 'destroy')
  b.provider.disconnect()
  client.close()
  clientClosed = true
  await expect
    .poll(
      () =>
        destroy.mock.contexts.filter((doc) => doc !== a.doc && doc !== b.doc)
          .length,
    )
    .toBeGreaterThanOrEqual(2)

  const returning = stock(endpoint, 'collaboration')
  await expect.poll(() => returning.provider.synced).toBe(true)
  expect(returning.doc.getMap('nodes').toJSON()).toEqual(nodes.toJSON())
  expect(returning.doc.getMap('edges').toJSON()).toEqual(edges.toJSON())
})

it('preserves local fields when joining an initialized room and reports invalid stock graph records', async () => {
  const { endpoint } = await fixture()
  const stockClient = stock(endpoint, 'existing')
  await expect.poll(() => stockClient.provider.synced).toBe(true)
  const nodes = stockClient.doc.getMap<Y.Map<unknown>>('nodes')
  const edges = stockClient.doc.getMap<Y.Map<unknown>>('edges')
  const start = new Y.Map<unknown>(
    Object.entries({ ...node, parentId: 'group' }),
  )
  const group = new Y.Map<unknown>(Object.entries({ ...node, id: 'group' }))
  stockClient.doc.transact(() => {
    nodes.set('start', start)
    nodes.set('group', group)
    stockClient.doc.getMap('metadata').set('initialized', true)
    edges.set(
      'invalid-source',
      new Y.Map<unknown>([
        ['source', 1],
        ['target', 'group'],
      ]),
    )
    edges.set(
      'invalid-target',
      new Y.Map<unknown>([
        ['source', 'group'],
        ['target', 2],
      ]),
    )
    edges.set(
      'missing-source',
      new Y.Map<unknown>([
        ['source', 'gone'],
        ['target', 'group'],
      ]),
    )
  })
  const update = vi.fn()
  const status = vi.fn()
  const initial: Graph = {
    nodes: [node, { ...node, id: 'missing' }],
    edges: [],
  }
  const client = new YjsRoomClient('existing', initial, update, status)
  cleanups.push(() => client.close())
  client.change({ nodes: [node, { ...node, id: 'missing', x: 15 }], edges: [] })
  client.join()
  await expect.poll(() => status.mock.calls).toContainEqual(['live'])
  const projected: Graph = update.mock.lastCall?.[0]
  expect(projected.nodes.map((item) => item.id)).toEqual(['group', 'start'])
  expect(projected.edges).toEqual([])
  client.change({
    ...projected,
    nodes: projected.nodes.map((item) =>
      item.id === 'start' ? { ...item, parentId: undefined } : item,
    ),
  })
  await expect.poll(() => start.has('parentId')).toBe(false)
  stockClient.doc.getMap('nodes').set('invalid-record', 5)
  await expect
    .poll(() => status.mock.lastCall)
    .toEqual(['offline', 'Collaboration entities must be Y.Map records'])
})

async function handshake(url: string, origin?: string) {
  const peer = new WebSocket(url, { origin })
  peer.on('error', () => undefined)
  cleanups.push(() => peer.terminate())
  return new Promise<number>((resolve) => {
    peer.once('open', () => resolve(101))
    peer.once('unexpected-response', (_request, response) => {
      response.resume()
      resolve(response.statusCode ?? 0)
    })
  })
}

it('accepts same-origin handshakes and enforces room capacity and room IDs', async () => {
  const { endpoint, origin } = await fixture()
  expect(await handshake(endpoint + '/valid?fixture=1', origin)).toBe(101)
  expect(await handshake(endpoint + '/other', 'https://other.invalid')).toBe(
    403,
  )
  expect(await handshake(endpoint + '/invalid%20room')).toBe(403)
  for (let peer = 1; peer < 16; peer += 1) {
    expect(await handshake(endpoint + '/valid')).toBe(101)
  }
  expect(await handshake(endpoint + '/valid')).toBe(503)
  expect(await handshake(endpoint + '/independent')).toBe(101)
})
