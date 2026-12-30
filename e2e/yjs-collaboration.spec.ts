import { expect, test, type WebSocketRoute } from '@playwright/test'
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import NodeWebSocket from 'ws'

for (const reconnectOrder of ['freeflow first', 'stock provider first']) {
  test(`stock Yjs and Freeflow converge with ${reconnectOrder}`, async ({
    page,
    baseURL,
  }) => {
    if (!baseURL) throw new Error('Collaboration fixture requires a base URL')
    const room = crypto.randomUUID()
    const endpoint = new URL('/api/yjs', baseURL)
    endpoint.protocol = 'ws:'
    const doc = new Y.Doc()
    const isolated = new Y.Doc()
    const makeProvider = (id: string, document: Y.Doc) =>
      new WebsocketProvider(endpoint.href, id, document, {
        disableBc: true,
        WebSocketPolyfill: NodeWebSocket as unknown as typeof WebSocket,
      })
    const stock = makeProvider(room, doc)
    const other = makeProvider(room + '-isolated', isolated)
    let offline = false
    let activeSocket: WebSocketRoute | undefined
    await page.routeWebSocket('**/api/yjs/' + room, async (socket) => {
      if (offline) {
        await socket.close({ code: 1012, reason: 'Connection offline' })
        return
      }
      activeSocket = socket
      socket.connectToServer()
    })
    try {
      await page.goto('/rooms/yjs/' + room)
      await expect(page.getByText('Live', { exact: true })).toBeVisible()
      await expect.poll(() => stock.synced).toBe(true)
      await expect.poll(() => other.synced).toBe(true)
      const nodes = doc.getMap<Y.Map<unknown>>('nodes')
      const edges = doc.getMap<Y.Map<unknown>>('edges')
      const start = () =>
        [...nodes.values()].find((node) => node.get('label') === 'Start')
      await expect.poll(() => start()?.get('label')).toBe('Start')
      const first = start()
      if (!first) throw new Error('Missing start node in shared Yjs document')
      const x = Number(first.get('x'))

      offline = true
      if (!activeSocket)
        throw new Error('Freeflow WebSocket fixture did not connect')
      await activeSocket.close({ code: 1012, reason: 'Connection offline' })
      stock.disconnect()
      await expect(
        page.getByText('Reconnecting', { exact: true }),
      ).toBeVisible()
      const node = page.getByRole('group', { name: 'Start node' })
      await node.scrollIntoViewIfNeeded()
      const box = await node.boundingBox()
      if (!box) throw new Error('Expected the Start node')
      const screenX = box.x + box.width / 2
      const screenY = box.y + box.height / 2
      await page.mouse.move(screenX, screenY)
      await page.mouse.down()
      await page.mouse.move(screenX + 32, screenY, { steps: 8 })
      await page.mouse.up()
      doc.transact(() => {
        first.set('label', 'Changed from stock Yjs')
        edges.clear()
      })

      if (reconnectOrder === 'freeflow first') {
        offline = false
        await expect(page.getByText('Live', { exact: true })).toBeVisible()
        stock.connect()
      } else {
        stock.connect()
        await expect.poll(() => stock.synced).toBe(true)
        offline = false
      }
      await expect(
        page.getByRole('button', {
          name: 'Select Changed from stock Yjs node',
        }),
      ).toBeVisible()
      await expect.poll(() => Number(first.get('x'))).toBeGreaterThan(x)
      await expect(
        page.locator('#playground .freeflow__edge-path'),
      ).toHaveCount(0)
      expect(isolated.getMap('nodes').size).toBe(0)
      expect(isolated.getMap('edges').size).toBe(0)
      const nodeCount = nodes.size
      await page
        .getByRole('button', { name: 'Canvas interaction surface' })
        .click({
          button: 'right',
          position: { x: 24, y: 24 },
        })
      await expect.poll(() => nodes.size).toBe(nodeCount + 1)
      await expect(page.getByText('New node', { exact: true })).toBeVisible()
      stock.disconnect()
      await page.close()
      const returning = new Y.Doc()
      const rejoined = makeProvider(room, returning)
      try {
        await expect.poll(() => rejoined.synced).toBe(true)
        expect(returning.getMap('nodes').toJSON()).toEqual(nodes.toJSON())
        expect(returning.getMap('edges').toJSON()).toEqual(edges.toJSON())
      } finally {
        rejoined.destroy()
        returning.destroy()
      }
    } finally {
      stock.destroy()
      other.destroy()
      doc.destroy()
      isolated.destroy()
    }
  })
}
