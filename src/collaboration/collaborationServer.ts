import { attachYjsRooms } from './yjsRoomServer.js'
import { readJsonBody, sendJson } from '../export/httpJson.js'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'
import { importGraph, type Graph } from '../freeflow/canvas/model.js'
import { MAXIMUM_ROOM_GRAPH_BYTES } from './roomTransport.js'

class CollaborationPayloadTooLargeError extends Error {}

function assertGraphWithinLimit(graph: Graph): void {
  if (
    Buffer.byteLength(JSON.stringify(graph), 'utf8') > MAXIMUM_ROOM_GRAPH_BYTES
  ) {
    throw new CollaborationPayloadTooLargeError(
      'Collaboration room graph exceeds maximum size',
    )
  }
}
import {
  applyGraphPatch,
  applyVersionedGraphPatch,
  assertPatchClient,
  effectiveVersionedPatch,
  maximumPatchClock,
  parseGraphPatch,
  patchIsEmpty,
  type CollaborationEvent,
  type CollaborationStreamEvent,
  type GraphPatch,
  type RoomSnapshot,
  type VersionStamp,
} from './collaborationProtocol.js'

interface Room {
  graph: Graph
  mutations: Map<string, number>
  fieldVersions: Map<string, VersionStamp>
  clock: number
  version: number
  events: CollaborationEvent[]
  listeners: Set<(event: CollaborationStreamEvent) => void>
  touchedAt: number
}

interface CollaborationLimits {
  maximumRooms: number
  maximumEventsPerRoom: number
  maximumMutationsPerRoom: number
  maximumVersionEntriesPerRoom: number
  maximumListenersPerRoom: number
  roomIdleMilliseconds: number
  now: () => number
}

class CollaborationCapacityError extends Error {}

const productionLimits: CollaborationLimits = {
  maximumRooms: 64,
  maximumEventsPerRoom: 32,
  maximumMutationsPerRoom: 128,
  maximumVersionEntriesPerRoom: 20_000,
  maximumListenersPerRoom: 16,
  roomIdleMilliseconds: 15 * 60 * 1000,
  now: Date.now,
}

export class CollaborationRooms {
  private readonly rooms = new Map<string, Room>()
  private readonly limits: CollaborationLimits

  constructor(limits: CollaborationLimits = productionLimits) {
    this.limits = limits
  }

  join(roomId: string, initialGraph: Graph): RoomSnapshot {
    validateRoomId(roomId)
    this.sweep()
    const existing = this.rooms.get(roomId)
    if (existing) {
      this.touch(existing)
      return snapshot(existing)
    }
    if (this.rooms.size >= this.limits.maximumRooms) {
      throw new CollaborationCapacityError(
        'Collaboration room capacity reached',
      )
    }
    const initial = importGraph(initialGraph)
    assertGraphWithinLimit(initial)
    const room: Room = {
      graph: initial,
      version: 0,
      mutations: new Map(),
      fieldVersions: new Map(),
      clock: 0,
      events: [],
      listeners: new Set(),
      touchedAt: this.limits.now(),
    }
    this.rooms.set(roomId, room)
    return snapshot(room)
  }

  apply(
    roomId: string,
    clientId: string,
    baseVersion: number,
    patch: GraphPatch,
    mutationId?: string,
  ): RoomSnapshot {
    validateRoomId(roomId)
    validateClientId(clientId)
    if (!Number.isSafeInteger(baseVersion) || baseVersion < 0) {
      throw new Error('baseVersion must be a non-negative integer')
    }
    const room = this.rooms.get(roomId)
    if (!room) throw new Error(`Unknown room: ${roomId}`)
    this.touch(room)
    if (baseVersion > room.version) {
      throw new Error('baseVersion is ahead of the room version')
    }
    if (mutationId !== undefined) validateClientId(mutationId)
    assertPatchClient(patch, clientId)
    const patchClock = maximumPatchClock(patch)
    if (patchClock > room.clock + 100_000) {
      throw new Error('Patch logical clock is too far ahead')
    }
    const key = clientId + '/' + mutationId
    if (mutationId && room.mutations.has(key)) return snapshot(room)
    if (patchIsEmpty(patch)) return snapshot(room)
    const previousGraph = room.graph
    const nextFieldVersions = patch.versions
      ? new Map(room.fieldVersions)
      : room.fieldVersions
    const graph = patch.versions
      ? applyVersionedGraphPatch(room.graph, patch, nextFieldVersions)
      : applyGraphPatch(room.graph, patch)
    assertGraphWithinLimit(graph)
    if (patch.versions) room.fieldVersions = nextFieldVersions
    const eventPatch = patch.versions
      ? effectiveVersionedPatch(previousGraph, graph, patch)
      : patch
    const event: CollaborationEvent = {
      version: room.version + 1,
      clientId,
      mutationId,
      patch: eventPatch,
    }
    if (mutationId) room.mutations.set(key, event.version)
    room.graph = graph
    room.clock = Math.max(room.clock, patchClock)
    room.version = event.version
    room.events.push(event)
    this.compact(room)
    for (const listener of room.listeners) {
      try {
        listener(event)
      } catch {
        room.listeners.delete(listener)
      }
    }
    return snapshot(room)
  }

  subscribe(
    roomId: string,
    since: number,
    listener: (event: CollaborationStreamEvent) => void,
  ): () => void {
    validateRoomId(roomId)
    if (!Number.isSafeInteger(since) || since < 0) {
      throw new Error('since must be a non-negative integer')
    }
    const room = this.rooms.get(roomId)
    if (!room) throw new Error(`Unknown room: ${roomId}`)
    this.touch(room)
    if (room.listeners.size >= this.limits.maximumListenersPerRoom) {
      throw new CollaborationCapacityError(
        'Collaboration room listener capacity reached',
      )
    }
    const earliestVersion = room.events[0]?.version ?? room.version + 1
    if (since < earliestVersion - 1) {
      listener({ type: 'snapshot', ...snapshot(room) })
    } else {
      for (const event of room.events)
        if (event.version > since) listener(event)
    }
    room.listeners.add(listener)
    return () => {
      room.listeners.delete(listener)
      this.touch(room)
    }
  }

  private compact(room: Room): void {
    while (room.events.length > this.limits.maximumEventsPerRoom) {
      room.events.shift()
    }
    while (room.mutations.size > this.limits.maximumMutationsPerRoom) {
      const oldest = room.mutations.keys().next().value as string | undefined
      if (oldest === undefined) break
      room.mutations.delete(oldest)
    }
    while (room.fieldVersions.size > this.limits.maximumVersionEntriesPerRoom) {
      const oldest = room.fieldVersions.keys().next().value as
        string | undefined
      if (oldest === undefined) break
      room.fieldVersions.delete(oldest)
    }
  }

  private touch(room: Room): void {
    room.touchedAt = this.limits.now()
  }

  private sweep(): void {
    const expiration = this.limits.now() - this.limits.roomIdleMilliseconds
    for (const [roomId, room] of this.rooms) {
      if (room.listeners.size === 0 && room.touchedAt <= expiration) {
        this.rooms.delete(roomId)
      }
    }
  }
}

export function collaborationPlugin(): Plugin {
  const rooms = new CollaborationRooms()
  const middleware = createCollaborationMiddleware(rooms)
  return {
    name: 'freeflow-collaboration',
    configureServer(server) {
      server.middlewares.use(middleware)
      if (server.httpServer) attachYjsRooms(server.httpServer)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
      if (server.httpServer) attachYjsRooms(server.httpServer)
    },
  }
}

export function createCollaborationMiddleware(
  rooms: CollaborationRooms,
): Connect.NextHandleFunction {
  return (request, response, next) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const match = /^\/api\/collaboration\/([^/]+)\/(join|changes|events)$/.exec(
      url.pathname,
    )
    if (!match) {
      next()
      return
    }
    const roomId = decodeURIComponent(match[1])
    void handleRequest(rooms, roomId, match[2], url, request, response).catch(
      (error: unknown) => {
        if (response.headersSent) {
          response.end()
          return
        }
        const status =
          error instanceof CollaborationCapacityError
            ? 503
            : error instanceof CollaborationPayloadTooLargeError
              ? 413
              : 400
        sendJson(response, status, {
          error:
            error instanceof Error
              ? error.message
              : 'Collaboration request failed',
        })
      },
    )
  }
}

async function handleRequest(
  rooms: CollaborationRooms,
  roomId: string,
  action: string,
  url: URL,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (action === 'events') {
    if (request.method !== 'GET') throw new Error('Events require GET')
    const since = parseInteger(
      typeof request.headers['last-event-id'] === 'string'
        ? request.headers['last-event-id']
        : url.searchParams.get('since'),
      'since',
    )
    const buffered: CollaborationStreamEvent[] = []
    let streaming = false
    let unsubscribe: () => void
    const send = (event: CollaborationStreamEvent) => {
      if (!streaming) {
        buffered.push(event)
        return
      }
      if (!writeEvent(response, event)) {
        unsubscribe()
        response.end()
      }
    }
    unsubscribe = rooms.subscribe(roomId, since, send)
    response.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    })
    streaming = true
    for (const event of buffered) {
      if (!writeEvent(response, event)) {
        unsubscribe()
        response.end()
        return
      }
    }
    request.on('close', unsubscribe)
    response.write(': connected\n\n')
    return
  }
  if (request.method !== 'POST') throw new Error(`${action} requires POST`)
  const body = await readJsonBody(request, 256_000)
  if (!isRecord(body)) throw new Error('Request body must be an object')
  if (action === 'join') {
    if (typeof body.clientId !== 'string')
      throw new Error('clientId is required')
    validateClientId(body.clientId)
    sendJson(response, 200, rooms.join(roomId, importGraph(body.graph)))
    return
  }
  if (typeof body.clientId !== 'string') throw new Error('clientId is required')
  if (typeof body.baseVersion !== 'number') {
    throw new Error('baseVersion is required')
  }
  sendJson(
    response,
    200,
    rooms.apply(
      roomId,
      body.clientId,
      body.baseVersion,
      parseGraphPatch(body.patch),
      typeof body.mutationId === 'string' ? body.mutationId : undefined,
    ),
  )
}

function writeEvent(
  response: ServerResponse,
  event: CollaborationStreamEvent,
): boolean {
  return response.write(
    `id: ${event.version}\ndata: ${JSON.stringify(event)}\n\n`,
  )
}

function snapshot(room: Room): RoomSnapshot {
  return {
    version: room.version,
    graph: importGraph(room.graph),
    clock: room.clock,
  }
}

function validateRoomId(roomId: string): void {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(roomId)) {
    throw new Error('Invalid room id')
  }
}

function validateClientId(clientId: string): void {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(clientId)) {
    throw new Error('Invalid client id')
  }
}

function parseInteger(value: string | null, name: string): number {
  if (value === null || !/^\d+$/.test(value)) {
    throw new Error(`${name} must be a non-negative integer`)
  }
  return Number(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
