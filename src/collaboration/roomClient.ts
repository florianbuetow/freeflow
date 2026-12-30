import {
  applyGraphPatch,
  diffGraph,
  parseGraphPatch,
  patchIsEmpty,
  maximumPatchClock,
  stampGraphPatch,
  type GraphPatch,
  type RoomSnapshot,
} from './collaborationProtocol'
import { importGraph, type Graph } from '../freeflow/canvas/model'
import type { RoomStatus, RoomTransport } from './roomTransport'

export type { RoomStatus } from './roomTransport'

class RoomRejectedError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function snapshot(response: Response): Promise<RoomSnapshot> {
  if (!response.ok) {
    let message = 'Room request failed'
    try {
      const body = (await response.json()) as { error?: unknown }
      if (typeof body.error === 'string') message = body.error
    } catch {
      if (response.statusText) message = response.statusText
    }
    if (response.status >= 400 && response.status < 500) {
      throw new RoomRejectedError(message, response.status)
    }
    throw new Error(message)
  }
  const body = await response.json()
  if (!Number.isSafeInteger(body.version) || body.version < 0)
    throw new Error('Room snapshot requires a nonnegative integer version')
  if (
    body.clock !== undefined &&
    (!Number.isSafeInteger(body.clock) || body.clock < 0)
  )
    throw new Error('Room snapshot requires a nonnegative logical clock')
  return {
    graph: importGraph(body.graph),
    version: body.version,
    clock: typeof body.clock === 'number' ? body.clock : 0,
  }
}
export class RoomClient implements RoomTransport {
  private readonly room: string
  private readonly clientId = crypto.randomUUID()
  private readonly update: (graph: Graph) => void
  private readonly status: (status: RoomStatus, error?: string) => void
  private queue: { id: string; patch: GraphPatch }[] = []
  private canonical: Graph
  private projected: Graph
  private version = -1
  private clock = 0
  private events?: EventSource
  private retry?: ReturnType<typeof setTimeout>
  private stopped = false
  private sending = false
  private joining = false
  private retryAttempts = 0
  constructor(
    room: string,
    graph: Graph,
    update: (graph: Graph) => void,
    status: (status: RoomStatus, error?: string) => void,
  ) {
    this.room = '/api/collaboration/' + encodeURIComponent(room) + '/'
    this.canonical = graph
    this.projected = graph
    this.update = update
    this.status = status
  }
  change(graph: Graph) {
    const patch = diffGraph(this.projected, graph)
    if (patchIsEmpty(patch)) return
    this.projected = graph
    if (this.sending && this.queue.length > 0) {
      const active = this.queue[0]
      const afterActive = applyGraphPatch(this.canonical, active.patch)
      const combined = diffGraph(afterActive, graph)
      this.queue = patchIsEmpty(combined)
        ? [active]
        : [active, { id: crypto.randomUUID(), patch: this.stamp(combined) }]
    } else {
      const combined = diffGraph(this.canonical, graph)
      this.queue = patchIsEmpty(combined)
        ? []
        : [{ id: crypto.randomUUID(), patch: this.stamp(combined) }]
    }
    void this.flush()
  }
  private project() {
    const next = this.queue.reduce(
      (graph, item) => applyGraphPatch(graph, item.patch),
      this.canonical,
    )
    const changed = !patchIsEmpty(diffGraph(this.projected, next))
    this.projected = next
    if (changed) this.update(next)
  }
  private failed(error: unknown) {
    if (this.stopped) return
    this.status(
      'reconnecting',
      error instanceof Error ? error.message : String(error),
    )
    this.events?.close()
    clearTimeout(this.retry)
    this.retryAttempts += 1
    const delay = Math.min(1_000 * 2 ** (this.retryAttempts - 1), 30_000)
    this.retry = setTimeout(() => void this.join(), delay)
  }
  async join() {
    if (this.stopped || this.joining) return
    this.joining = true
    try {
      const response = await fetch(this.room + 'join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: this.clientId,
          graph: this.canonical,
        }),
      })
      const data = await snapshot(response)
      if (this.stopped) return
      clearTimeout(this.retry)
      this.retry = undefined
      this.version = data.version
      this.clock = Math.max(this.clock, data.clock ?? 0)
      this.canonical = data.graph
      this.project()
      const events = new EventSource(this.room + 'events?since=' + data.version)
      this.events?.close()
      this.events = events
      events.onopen = () => {
        if (!this.stopped) {
          if (this.queue.length === 0) this.retryAttempts = 0
          this.status('live')
          void this.flush()
        }
      }
      events.onerror = () => {
        if (this.events === events) {
          this.failed(new Error('Room connection interrupted'))
        }
      }
      events.onmessage = (e) => {
        if (this.stopped || this.events !== events) return
        try {
          const event = JSON.parse(e.data)
          if (!Number.isSafeInteger(event.version))
            throw new Error('Invalid room event version')
          if (event.type === 'snapshot') {
            if (event.version < this.version) return
            this.canonical = importGraph(event.graph)
            this.version = event.version
            this.clock = Math.max(this.clock, Number(event.clock ?? 0))
            this.project()
            return
          }
          if (event.version <= this.version) return
          if (event.version !== this.version + 1)
            throw new Error('Room event missing')
          const patch = parseGraphPatch(event.patch)
          this.clock = Math.max(this.clock, maximumPatchClock(patch))
          this.canonical = applyGraphPatch(this.canonical, patch)
          this.version = event.version
          if (event.clientId === this.clientId)
            this.queue = this.queue.filter((p) => p.id !== event.mutationId)
          this.project()
        } catch (error) {
          this.failed(error)
        }
      }
      void this.flush()
    } catch (error) {
      this.failed(error)
    } finally {
      this.joining = false
    }
  }
  private async flush() {
    if (this.sending || this.stopped || this.version < 0) return
    this.sending = true
    try {
      while (this.queue.length && !this.stopped) {
        const first = this.queue[0]
        const response = await fetch(this.room + 'changes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientId: this.clientId,
            mutationId: first.id,
            baseVersion: this.version,
            patch: first.patch,
          }),
        })
        let data: RoomSnapshot
        try {
          data = await snapshot(response)
        } catch (error) {
          if (error instanceof RoomRejectedError) {
            this.queue = this.queue.filter((p) => p.id !== first.id)
            this.project()
            if (!this.stopped) this.status('live', error.message)
            continue
          }
          throw error
        }
        if (this.stopped) return
        this.queue = this.queue.filter((p) => p.id !== first.id)
        if (data.version >= this.version) {
          this.version = data.version
          this.canonical = data.graph
        }
        this.project()
      }
      if (this.queue.length === 0) this.retryAttempts = 0
    } catch (error) {
      this.failed(error)
    } finally {
      this.sending = false
    }
  }
  close() {
    this.stopped = true
    clearTimeout(this.retry)
    this.events?.close()
  }

  private stamp(patch: GraphPatch): GraphPatch {
    this.clock += 1
    return stampGraphPatch(patch, {
      counter: this.clock,
      clientId: this.clientId,
    })
  }
}
