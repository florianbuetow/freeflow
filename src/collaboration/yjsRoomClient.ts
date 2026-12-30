import { WebsocketProvider } from 'y-websocket'
import * as Y from 'yjs'
import {
  diffGraph,
  patchIsEmpty,
  type GraphPatch,
} from './collaborationProtocol'
import { importGraph, type Graph } from '../freeflow/canvas/model'
import type { RoomStatus, RoomTransport } from './roomTransport'

type Fields = Y.Map<unknown>

function applyChanges<T extends { id: string }>(
  target: Y.Map<Fields>,
  changes: { upsert: T[]; remove: string[]; fields?: Record<string, string[]> },
) {
  for (const id of changes.remove) target.delete(id)
  for (const entity of changes.upsert) {
    const values: Record<string, unknown> = { ...entity }
    const fields = changes.fields?.[entity.id]
    let entry = target.get(entity.id)
    // An update to a deleted entity must not recreate it.
    if (!entry && fields) continue
    if (!entry) {
      entry = new Y.Map()
      target.set(entity.id, entry)
    }
    for (const key of fields ?? Object.keys(values)) {
      if (values[key] === undefined) entry.delete(key)
      else entry.set(key, values[key])
    }
  }
}

function readCollection(
  collection: Y.Map<Fields>,
): Array<{ id: string } & Record<string, unknown>> {
  return [...collection.keys()].sort().map((id) => {
    const entry = collection.get(id)
    if (!(entry instanceof Y.Map))
      throw new Error('Collaboration entities must be Y.Map records')
    const values: Record<string, unknown> = entry.toJSON()
    return { ...values, id }
  })
}

export class YjsRoomClient implements RoomTransport {
  private readonly doc = new Y.Doc()
  private readonly nodes = this.doc.getMap<Fields>('nodes')
  private readonly edges = this.doc.getMap<Fields>('edges')
  private readonly metadata = this.doc.getMap<boolean>('metadata')
  private readonly provider: WebsocketProvider
  private readonly initialGraph: Graph
  private graph: Graph
  private synced = false

  constructor(
    room: string,
    graph: Graph,
    update: (graph: Graph) => void,
    status: (status: RoomStatus, error?: string) => void,
  ) {
    this.initialGraph = graph
    this.graph = graph
    const endpoint = new URL('/api/yjs', location.href)
    endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
    this.provider = new WebsocketProvider(endpoint.href, room, this.doc, {
      connect: false,
      disableBc: true,
    })
    const publish = () => {
      try {
        const nodes = readCollection(this.nodes)
        const nodeIds = new Set(nodes.map((node) => node.id))
        const next = importGraph({
          nodes,
          edges: readCollection(this.edges).filter(
            (edge) =>
              typeof edge.source === 'string' &&
              typeof edge.target === 'string' &&
              nodeIds.has(edge.source) &&
              nodeIds.has(edge.target),
          ),
        })
        if (!patchIsEmpty(diffGraph(this.graph, next))) {
          this.graph = next
          update(next)
        }
        status('live')
      } catch (error) {
        status(
          'offline',
          error instanceof Error ? error.message : String(error),
        )
      }
    }
    this.doc.on('afterTransaction', (transaction: Y.Transaction) => {
      if (
        this.provider.synced &&
        transaction.origin !== this &&
        transaction.changed.size > 0
      ) {
        publish()
      }
    })
    this.provider.on('status', ({ status: state }) => {
      if (state === 'disconnected')
        status('reconnecting', 'Room connection interrupted')
    })
    this.provider.on('closed', ({ reason }) => status('offline', reason))
    this.provider.on('sync', (synced) => {
      if (!synced) return
      if (!this.synced) {
        const pending = diffGraph(this.initialGraph, this.graph)
        this.synced = true
        this.doc.transact(() => {
          if (!this.metadata.get('initialized')) {
            if (this.nodes.size === 0 && this.edges.size === 0) {
              this.apply(diffGraph({ nodes: [], edges: [] }, this.initialGraph))
            }
            this.metadata.set('initialized', true)
          }
          this.apply(pending)
        }, this)
      }
      publish()
    })
  }

  join() {
    this.provider.connect()
  }

  change(graph: Graph) {
    const patch = diffGraph(this.graph, graph)
    this.graph = graph
    if (this.synced && !patchIsEmpty(patch)) {
      this.doc.transact(() => this.apply(patch), this)
    }
  }

  close() {
    this.provider.destroy()
    this.doc.destroy()
  }

  private apply(patch: GraphPatch) {
    applyChanges(this.nodes, patch.nodes)
    applyChanges(this.edges, patch.edges)
  }
}
