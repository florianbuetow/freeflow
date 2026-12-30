import type { Graph } from '../freeflow/canvas/model.js'

export type RoomStatus = 'connecting' | 'live' | 'reconnecting' | 'offline'

export const roomIdPattern = /^[a-zA-Z0-9_-]{1,80}$/

export const MAXIMUM_ROOM_GRAPH_BYTES = 1_048_576

export interface RoomTransport {
  join(): Promise<void> | void
  change(graph: Graph): void
  close(): void
}
