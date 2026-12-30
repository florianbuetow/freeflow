import { describe, expect, it, vi } from 'vitest'
import type { Graph } from '../freeflow/canvas/model'
import { createRenderMiddleware, renderGraph } from './renderServer'
import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'

const graph: Graph = {
  nodes: [
    {
      id: 'a',
      label: 'Source',
      kind: 'trigger',
      x: 0,
      y: 0,
      width: 120,
      height: 60,
      color: '#9c76ce',
    },
    {
      id: 'b',
      label: 'Target',
      kind: 'output',
      x: 220,
      y: 0,
      width: 120,
      height: 60,
      color: '#548d73',
    },
  ],
  edges: [{ id: 'a-b', source: 'a', target: 'b', label: '', type: 'straight' }],
}

describe('renderGraph', () => {
  it(
    'returns SVG markup and an SVG-faithful Chromium PNG for a graph',
    { timeout: 30_000 },
    async () => {
      const image = await renderGraph(graph)

      expect(image.svg).toContain('<svg')
      expect(image.svg).toContain('data-node-id="a"')
      expect(image.png).toMatch(/^data:image\/png;base64,/)
      const png = Buffer.from(image.png.split(',')[1], 'base64')
      expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    },
  )
})

it.each([
  ['GET', '', 'require POST'],
  ['POST', '{', 'not valid JSON'],
  ['POST', 'null', 'must be an object'],
  ['POST', '{"graph":{"nodes":[]}}', 'arrays'],
])('reports invalid render requests (%s %s)', async (method, body, message) => {
  const request = Object.assign(Readable.from([body]), {
    method,
    url: '/api/render',
  }) as IncomingMessage
  const result = await new Promise<{ status: number; body: string }>(
    (resolve) => {
      let status = 0
      const res = {
        writeHead(code: number) {
          status = code
        },
        end(text: string) {
          resolve({ status, body: text })
        },
      }
      createRenderMiddleware()(
        request,
        res as unknown as ServerResponse,
        () => {
          throw new Error('Render route should be handled')
        },
      )
    },
  )
  expect(result.status).toBe(400)
  expect(JSON.parse(result.body).error).toContain(message)
})
it('passes unrelated routes to subsequent middleware', () => {
  let called = false
  createRenderMiddleware()(
    { url: '/api/other' } as IncomingMessage,
    {} as ServerResponse,
    () => {
      called = true
    },
  )
  expect(called).toBe(true)
})

it('returns renderer overloads and failures with distinct statuses', async () => {
  for (const [status, message] of [
    [503, 'Render queue is full; retry later'],
    [504, 'Render timed out'],
    [500, 'Browser crashed'],
  ] as const) {
    const result = await invokeExecutor({
      render: () =>
        Promise.reject(
          status === 500
            ? new Error(message)
            : Object.assign(new Error(message), { status }),
        ),
    })
    expect(result.status).toBe(status)
    expect(result.body).toContain(
      status === 500 ? 'Graph rendering failed' : message,
    )
  }
})

it('rejects graphs over the render complexity limit before launching Chromium', async () => {
  const nodes = Array.from({ length: 2_001 }, (_, index) => ({
    ...graph.nodes[0],
    id: `node-${index}`,
    x: index,
  }))
  const request = Object.assign(
    Readable.from([JSON.stringify({ graph: { nodes, edges: [] } })]),
    { method: 'POST', url: '/api/render' },
  ) as IncomingMessage
  const result = await new Promise<{ status: number; body: string }>(
    (resolve) => {
      let status = 0
      const response = {
        headersSent: false,
        writeHead(code: number) {
          status = code
          response.headersSent = true
        },
        end(body: string) {
          resolve({ status, body })
        },
      }
      createRenderMiddleware()(
        request,
        response as unknown as ServerResponse,
        vi.fn(),
      )
    },
  )
  expect(result.status).toBe(413)
  expect(result.body).toContain('2000 nodes')
})

it('rejects render dimensions that could exhaust screenshot memory', async () => {
  const result = await invokeExecutor(
    { render: (value) => renderGraph(value) },
    {
      ...graph,
      nodes: [graph.nodes[0], { ...graph.nodes[1], x: 30_000 }],
    },
  )
  expect(result.status).toBe(413)
  expect(result.body).toContain('canvas dimensions')
})

async function invokeExecutor(
  executor: {
    render: (value: Graph) => Promise<{ svg: string; png: string }>
  },
  value: Graph = graph,
) {
  const request = Object.assign(
    Readable.from([JSON.stringify({ graph: value })]),
    {
      method: 'POST',
      url: '/api/render',
    },
  ) as IncomingMessage
  return new Promise<{ status: number; body: string }>((resolve) => {
    let status = 0
    const response = {
      headersSent: false,
      writeHead(code: number) {
        status = code
        response.headersSent = true
      },
      end(body: string) {
        resolve({ status, body })
      },
    }
    createRenderMiddleware(executor)(
      request,
      response as unknown as ServerResponse,
      vi.fn(),
    )
  })
}
