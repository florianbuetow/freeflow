import { readGraphValue } from '../editor/documentFile.ts'
import { readJsonBody, sendJson } from './httpJson.js'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { chromium, type Browser } from '@playwright/test'
import type { Connect, Plugin } from 'vite'
import { exportSvg } from './svgExport.ts'
import { importGraph, type Graph } from '../freeflow/canvas/model.js'

const maximumBodyLength = 1_000_000
const maximumNodes = 2_000
const maximumEdges = 4_000
const maximumSvgBytes = 5_000_000
const maximumCoordinateMagnitude = 100_000
const maximumNodeSide = 10_000
const maximumCanvasSide = 20_000

export interface RenderedGraph {
  svg: string
  png: string
}

interface RenderExecutor {
  render: (graph: Graph) => Promise<RenderedGraph>
}

class RenderHttpError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

class ChromiumRenderQueue implements RenderExecutor {
  private active = 0
  private readonly pending: Array<{
    graph: Graph
    resolve: (value: RenderedGraph) => void
    reject: (error: unknown) => void
  }> = []
  private browserPromise?: Promise<Browser>
  private closed = false
  private readonly concurrency: number
  private readonly maximumQueueLength: number
  private readonly timeoutMilliseconds: number

  constructor(
    concurrency: number,
    maximumQueueLength: number,
    timeoutMilliseconds: number,
  ) {
    this.concurrency = concurrency
    this.maximumQueueLength = maximumQueueLength
    this.timeoutMilliseconds = timeoutMilliseconds
  }

  render(graph: Graph): Promise<RenderedGraph> {
    if (this.closed) {
      return Promise.reject(
        new RenderHttpError('Render service is closed', 503),
      )
    }
    let validGraph: Graph
    try {
      validGraph = validateRenderGraph(graph)
    } catch (error) {
      return Promise.reject(error)
    }
    if (
      this.active >= this.concurrency &&
      this.pending.length >= this.maximumQueueLength
    ) {
      return Promise.reject(
        new RenderHttpError('Render queue is full; retry later', 503),
      )
    }
    return new Promise((resolve, reject) => {
      this.pending.push({ graph: validGraph, resolve, reject })
      this.drain()
    })
  }

  async close(): Promise<void> {
    this.closed = true
    for (const task of this.pending.splice(0)) {
      task.reject(new RenderHttpError('Render service is closed', 503))
    }
    const browser = await this.browserPromise?.catch(() => undefined)
    this.browserPromise = undefined
    await browser?.close()
  }

  private drain(): void {
    while (this.active < this.concurrency && this.pending.length > 0) {
      const task = this.pending.shift()
      if (!task) return
      this.active += 1
      void this.execute(task)
    }
  }

  private async execute(task: (typeof this.pending)[number]): Promise<void> {
    try {
      task.resolve(await this.renderNow(task.graph))
    } catch (error) {
      task.reject(error)
    } finally {
      this.active -= 1
      this.drain()
    }
  }

  private async renderNow(graph: Graph): Promise<RenderedGraph> {
    const svg = exportSvg(graph)
    if (Buffer.byteLength(svg) > maximumSvgBytes) {
      throw new RenderHttpError('Rendered SVG is too large', 413)
    }
    return { svg, png: await this.rasterizeSvg(svg) }
  }

  private async rasterizeSvg(svg: string): Promise<string> {
    const browser = await this.browser()
    const context = await browser.newContext({
      javaScriptEnabled: false,
      offline: true,
    })
    try {
      const page = await context.newPage()
      const source = Buffer.from(svg).toString('base64')
      const operation = async () => {
        await page.setContent(
          `<html><body style="margin:0"><img alt="Rendered graph" src="data:image/svg+xml;base64,${source}"></body></html>`,
        )
        const png = await page
          .getByAltText('Rendered graph')
          .screenshot({ type: 'png' })
        return `data:image/png;base64,${png.toString('base64')}`
      }
      return await timeout(operation(), this.timeoutMilliseconds)
    } finally {
      await context.close()
    }
  }

  private async browser(): Promise<Browser> {
    if (this.closed) {
      throw new RenderHttpError('Render service is closed', 503)
    }
    if (!this.browserPromise) {
      const launch = chromium.launch({ headless: true })
      this.browserPromise = timeout(launch, this.timeoutMilliseconds).catch(
        (error) => {
          this.browserPromise = undefined
          void launch.then((browser) => browser.close()).catch(() => undefined)
          throw error
        },
      )
    }
    const current = await this.browserPromise
    if (current?.isConnected()) return current
    const launch = chromium.launch({ headless: true })
    this.browserPromise = timeout(launch, this.timeoutMilliseconds).catch(
      (error) => {
        this.browserPromise = undefined
        void launch.then((browser) => browser.close()).catch(() => undefined)
        throw error
      },
    )
    return this.browserPromise
  }
}

const sharedRenderer = new ChromiumRenderQueue(2, 8, 15_000)

/** Renders the exact shared SVG through an offline, script-disabled Chromium context. */
export async function renderGraph(graph: Graph): Promise<RenderedGraph> {
  const renderer = new ChromiumRenderQueue(1, 0, 15_000)
  try {
    return await renderer.render(graph)
  } finally {
    await renderer.close()
  }
}

export function renderPlugin(): Plugin {
  const middleware = createRenderMiddleware(sharedRenderer)
  return {
    name: 'freeflow-render-server',
    configureServer(server) {
      server.middlewares.use(middleware)
      server.httpServer?.once('close', () => void sharedRenderer.close())
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
      server.httpServer?.once('close', () => void sharedRenderer.close())
    },
    async closeBundle() {
      await sharedRenderer.close()
    },
  }
}

export function createRenderMiddleware(
  executor: RenderExecutor = sharedRenderer,
): Connect.NextHandleFunction {
  return (request, response, next) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (url.pathname !== '/api/render') {
      next()
      return
    }
    void handleRender(executor, request, response).catch((error: unknown) => {
      if (response.headersSent) {
        response.end()
        return
      }
      const explicitStatus = explicitRenderErrorStatus(error)
      if (explicitStatus !== undefined) {
        sendJson(response, explicitStatus, {
          error:
            error instanceof Error ? error.message : 'Graph rendering failed',
        })
        return
      }
      console.error('Graph rendering failed:', error)
      sendJson(response, 500, { error: 'Graph rendering failed' })
    })
  }
}

async function handleRender(
  executor: RenderExecutor,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== 'POST') {
    throw new RenderHttpError('Render requests require POST', 400)
  }
  let graph: Graph
  try {
    const payload = await readJsonBody(request, maximumBodyLength)
    if (!isRecord(payload)) {
      throw new Error('Render request body must be an object')
    }
    graph = readGraphValue(payload.graph).graph
  } catch (error) {
    throw new RenderHttpError(
      error instanceof Error ? error.message : 'Invalid render request',
      400,
    )
  }
  sendJson(response, 200, await executor.render(graph))
}

function validateRenderGraph(graph: Graph): Graph {
  const validGraph = importGraph(graph)
  if (validGraph.nodes.length > maximumNodes) {
    throw new RenderHttpError(`Graph exceeds ${maximumNodes} nodes`, 413)
  }
  if (validGraph.edges.length > maximumEdges) {
    throw new RenderHttpError(`Graph exceeds ${maximumEdges} edges`, 413)
  }
  if (
    validGraph.nodes.some(
      (node) =>
        Math.abs(node.x) > maximumCoordinateMagnitude ||
        Math.abs(node.y) > maximumCoordinateMagnitude ||
        node.width > maximumNodeSide ||
        node.height > maximumNodeSide,
    )
  ) {
    throw new RenderHttpError(
      'Graph coordinates or node dimensions are too large',
      413,
    )
  }
  if (validGraph.nodes.length > 0) {
    const left = Math.min(...validGraph.nodes.map((node) => node.x))
    const top = Math.min(...validGraph.nodes.map((node) => node.y))
    const right = Math.max(
      ...validGraph.nodes.map((node) => node.x + node.width),
    )
    const bottom = Math.max(
      ...validGraph.nodes.map((node) => node.y + node.height),
    )
    if (right - left > maximumCanvasSide || bottom - top > maximumCanvasSide) {
      throw new RenderHttpError('Rendered canvas dimensions are too large', 413)
    }
  }
  return validGraph
}

function explicitRenderErrorStatus(error: unknown): number | undefined {
  if (error instanceof RenderHttpError) return error.status
  if (
    isRecord(error) &&
    typeof error.status === 'number' &&
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status <= 599
  ) {
    return error.status
  }
  return undefined
}

async function timeout<T>(
  operation: Promise<T>,
  milliseconds: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new RenderHttpError('Render timed out', 504)),
      milliseconds,
    )
  })
  try {
    return await Promise.race([operation, expired])
  } finally {
    clearTimeout(timer)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
