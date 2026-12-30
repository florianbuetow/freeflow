import type { IncomingMessage } from 'node:http'
import type { HttpServer } from 'vite'
import type { Duplex } from 'node:stream'
import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import {
  applyAwarenessUpdate,
  Awareness,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness'
import * as sync from 'y-protocols/sync'
import * as Y from 'yjs'
import { WebSocket, WebSocketServer } from 'ws'

const syncMessage = 0
const awarenessMessage = 1
const queryAwarenessMessage = 3
const maximumStateBytes = 1_048_576
const maximumAwarenessBytes = 8_192
const maximumRooms = 64
const maximumClientsPerRoom = 16
const idleMilliseconds = 15 * 60 * 1_000

interface Room {
  doc: Y.Doc
  awareness: Awareness
  clients: Map<WebSocket, { alive: boolean; clientId?: number }>
}

function frame(type: number, write: (encoder: encoding.Encoder) => void) {
  const encoder = encoding.createEncoder()
  encoding.writeVarUint(encoder, type)
  write(encoder)
  return encoding.toUint8Array(encoder)
}

function send(socket: WebSocket, packet: Uint8Array) {
  if (socket.readyState !== WebSocket.OPEN) return
  if (socket.bufferedAmount > maximumStateBytes) {
    socket.terminate()
    return
  }
  socket.send(packet)
}

function awarenessFrame(awareness: Awareness, clients: number[]) {
  return frame(awarenessMessage, (encoder) =>
    encoding.writeVarUint8Array(
      encoder,
      encodeAwarenessUpdate(awareness, clients),
    ),
  )
}

function broadcast(room: Room, packet: Uint8Array, origin: unknown) {
  for (const socket of room.clients.keys()) {
    if (socket !== origin) send(socket, packet)
  }
}

function createRoom(checkpoint?: Uint8Array): Room {
  const doc = new Y.Doc()
  if (checkpoint) Y.applyUpdate(doc, checkpoint)
  const awareness = new Awareness(doc)
  awareness.setLocalState(null)
  const room: Room = { doc, awareness, clients: new Map() }
  doc.on('update', (update: Uint8Array, origin: unknown) =>
    broadcast(
      room,
      frame(syncMessage, (encoder) => sync.writeUpdate(encoder, update)),
      origin,
    ),
  )
  awareness.on(
    'update',
    (
      {
        added,
        updated,
        removed,
      }: {
        added: number[]
        updated: number[]
        removed: number[]
      },
      origin: unknown,
    ) => {
      broadcast(
        room,
        awarenessFrame(awareness, [...added, ...updated, ...removed]),
        origin,
      )
    },
  )
  return room
}

function applyBoundedUpdate(doc: Y.Doc, update: Uint8Array, origin: WebSocket) {
  const candidate = new Y.Doc()
  try {
    Y.applyUpdate(candidate, Y.encodeStateAsUpdate(doc))
    Y.applyUpdate(candidate, update)
    const size = Y.encodeStateAsUpdate(candidate).byteLength
    if (
      size > maximumStateBytes ||
      candidate.store.pendingStructs ||
      candidate.store.pendingDs
    ) {
      throw new Error(
        'Collaboration update exceeds room capacity or requires unavailable state',
      )
    }
    Y.applyUpdate(doc, update, origin)
  } finally {
    candidate.destroy()
  }
}

function receive(room: Room, socket: WebSocket, packet: Uint8Array) {
  const decoder = decoding.createDecoder(packet)
  switch (decoding.readVarUint(decoder)) {
    case syncMessage: {
      const type = decoding.readVarUint(decoder)
      if (type === sync.messageYjsSyncStep1) {
        send(
          socket,
          frame(syncMessage, (encoder) =>
            sync.readSyncStep1(decoder, encoder, room.doc),
          ),
        )
        return
      }
      if (type === sync.messageYjsSyncStep2 || type === sync.messageYjsUpdate) {
        applyBoundedUpdate(
          room.doc,
          decoding.readVarUint8Array(decoder),
          socket,
        )
        return
      }
      throw new Error('Unknown Yjs sync message')
    }
    case awarenessMessage: {
      const update = decoding.readVarUint8Array(decoder)
      if (update.byteLength > maximumAwarenessBytes)
        throw new Error('Awareness packet is too large')
      const states = decoding.createDecoder(update)
      if (decoding.readVarUint(states) !== 1) return
      const id = decoding.readVarUint(states)
      const client = room.clients.get(socket)
      if (!client) throw new Error('Unknown collaboration client')
      if (
        id === room.doc.clientID ||
        (client.clientId !== undefined && client.clientId !== id) ||
        [...room.clients.values()].some(
          (peer) => peer !== client && peer.clientId === id,
        )
      ) {
        return
      }
      client.clientId = id
      applyAwarenessUpdate(room.awareness, update, socket)
      return
    }
    case queryAwarenessMessage:
      send(
        socket,
        awarenessFrame(room.awareness, [...room.awareness.getStates().keys()]),
      )
      return
    default:
      throw new Error('Unknown Yjs message')
  }
}

export function attachYjsRooms(server: HttpServer) {
  const socketServer = new WebSocketServer({
    noServer: true,
    maxPayload: maximumStateBytes + 1_024,
  })
  const rooms = new Map<string, Room>()
  const checkpoints = new Map<
    string,
    { bytes: Uint8Array; expires: ReturnType<typeof setTimeout> }
  >()
  let heartbeat: ReturnType<typeof setInterval> | undefined
  let closing = false

  const upgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const path = request.url?.split('?')[0]
    if (!path?.startsWith('/api/yjs/')) return
    const id = path.slice('/api/yjs/'.length)
    const origin = request.headers.origin
    // Browser upgrades must be same-origin. Non-browser Yjs providers need no Origin.
    const validOrigin =
      !origin ||
      ['http', 'https'].some(
        (scheme) => origin === scheme + '://' + request.headers.host,
      )
    if (!validOrigin || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    const existing = rooms.get(id)
    if (
      closing ||
      (existing && existing.clients.size >= maximumClientsPerRoom) ||
      (!existing &&
        !checkpoints.has(id) &&
        rooms.size + checkpoints.size >= maximumRooms)
    ) {
      socket.end(
        'HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n',
      )
      return
    }

    socketServer.handleUpgrade(request, socket, head, (client) => {
      const checkpoint = checkpoints.get(id)
      clearTimeout(checkpoint?.expires)
      checkpoints.delete(id)
      const room = existing ?? createRoom(checkpoint?.bytes)
      rooms.set(id, room)
      const state: { alive: boolean; clientId?: number } = { alive: true }
      room.clients.set(client, state)
      client.on('pong', () => {
        state.alive = true
      })
      client.on('error', () => client.terminate())
      client.on('message', (message, binary) => {
        if (!binary || !Buffer.isBuffer(message)) {
          client.close(1003, 'Expected a binary Yjs message')
          return
        }
        try {
          receive(room, client, message)
        } catch {
          client.close(4400, 'Invalid or oversized Yjs message')
        }
      })
      client.once('close', () => {
        room.clients.delete(client)
        if (state.clientId !== undefined) {
          removeAwarenessStates(room.awareness, [state.clientId], client)
          room.awareness.meta.delete(state.clientId)
        }
        if (room.clients.size !== 0) return
        rooms.delete(id)
        if (!closing) {
          const bytes = Y.encodeStateAsUpdate(room.doc)
          const expires = setTimeout(
            () => checkpoints.delete(id),
            idleMilliseconds,
          )
          expires.unref()
          checkpoints.set(id, { bytes, expires })
        }
        room.doc.destroy()
        if (rooms.size === 0) {
          clearInterval(heartbeat)
          heartbeat = undefined
        }
      })
      heartbeat ??= setInterval(() => {
        for (const activeRoom of rooms.values()) {
          for (const [peer, peerState] of activeRoom.clients) {
            if (!peerState.alive) {
              peer.terminate()
            } else {
              peerState.alive = false
              peer.ping()
            }
          }
        }
      }, 30_000).unref()
      send(
        client,
        frame(syncMessage, (encoder) => sync.writeSyncStep1(encoder, room.doc)),
      )
      send(
        client,
        awarenessFrame(room.awareness, [...room.awareness.getStates().keys()]),
      )
    })
  }
  server.on('upgrade', upgrade)
  const close = () => {
    closing = true
    server.off('upgrade', upgrade)
    clearInterval(heartbeat)
    for (const room of rooms.values()) {
      for (const socket of room.clients.keys()) socket.terminate()
    }
    for (const checkpoint of checkpoints.values())
      clearTimeout(checkpoint.expires)
    checkpoints.clear()
    socketServer.close()
  }
  server.once('close', close)
  return close
}
