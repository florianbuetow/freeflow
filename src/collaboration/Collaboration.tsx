import { useEffect, useRef, useState } from 'react'
import { RoomClient } from './roomClient'
import {
  roomIdPattern,
  type RoomStatus,
  type RoomTransport,
} from './roomTransport'
import { YjsRoomClient } from './yjsRoomClient'
import type { Graph } from '../freeflow/canvas/model'
import './Collaboration.css'

type RoomProtocol = 'native' | 'yjs'

function roomIdFromPath(path: string, protocol: RoomProtocol) {
  const match = /^\/rooms\/(native|yjs)\/([a-zA-Z0-9_-]{1,80})\/?$/.exec(path)
  return match?.[1] === protocol ? match[2] : undefined
}

function roomIdFromInput(input: string, protocol: RoomProtocol) {
  const value = input.trim()
  if (roomIdPattern.test(value)) return value
  if (!URL.canParse(value, location.href)) return undefined
  const url = new URL(value, location.href)
  return url.origin === location.origin
    ? roomIdFromPath(url.pathname, protocol)
    : undefined
}

export function Collaboration({
  graph,
  onChange,
  protocol = 'native',
  initialRoom,
}: {
  graph: Graph
  onChange: (graph: Graph) => void
  protocol?: RoomProtocol
  initialRoom?: string
}) {
  const [room, setRoom] = useState(() => {
    if (initialRoom !== undefined && !roomIdPattern.test(initialRoom)) {
      throw new Error('Room ids use letters, numbers, underscores, and hyphens')
    }
    return initialRoom ?? null
  })
  const [roomInput, setRoomInput] = useState('')
  const roomToJoin = roomIdFromInput(roomInput, protocol)
  const [status, setStatus] = useState<RoomStatus>(
      room ? 'connecting' : 'offline',
    ),
    [error, setError] = useState(''),
    [copied, setCopied] = useState(false),
    [manual, setManual] = useState('')
  const client = useRef<RoomTransport | null>(null),
    latest = useRef({ graph, onChange }),
    shareRequest = useRef(0)
  useEffect(() => {
    latest.current = { graph, onChange }
    client.current?.change(graph)
  }, [graph, onChange])
  useEffect(() => {
    if (!room) return
    const Client = protocol === 'yjs' ? YjsRoomClient : RoomClient
    const roomClient = new Client(
      room,
      latest.current.graph,
      (next) => latest.current.onChange(next),
      (state, reason) => {
        if (client.current !== roomClient) return
        setStatus(state)
        setError(reason ?? '')
      },
    )
    client.current = roomClient
    void roomClient.join()
    return () => {
      client.current = null
      roomClient.close()
    }
  }, [room, protocol])
  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timeout)
  }, [copied])
  function enterRoom(id: string | null) {
    if (room === id) return
    shareRequest.current += 1
    setRoom(id)
    setStatus(id ? 'connecting' : 'offline')
    setManual('')
    setError('')
    setCopied(false)
  }
  async function share() {
    const id = room ?? crypto.randomUUID()
    enterRoom(id)
    const url = new URL(`/rooms/${protocol}/${id}`, location.origin)
    const request = ++shareRequest.current
    try {
      await navigator.clipboard.writeText(url.href)
      if (request === shareRequest.current) {
        setManual('')
        setCopied(true)
      }
    } catch {
      if (request === shareRequest.current) setManual(url.href)
    }
  }
  return (
    <div className="collaboration" style={{ flexWrap: 'wrap' }}>
      {protocol === 'yjs' && (
        <>
          <button type="button" onClick={() => enterRoom(crypto.randomUUID())}>
            Create new flow
          </button>
          <input
            aria-label="Room id or link"
            placeholder="Room id or link"
            value={roomInput}
            onChange={(event) => setRoomInput(event.target.value)}
          />
          <button
            type="button"
            disabled={!roomToJoin}
            onClick={() => {
              if (roomToJoin) enterRoom(roomToJoin)
            }}
          >
            Join flow
          </button>
        </>
      )}
      <span
        title={error}
        className={'collaboration-status ' + status}
        aria-live="polite"
      >
        <span aria-hidden="true" />
        {
          {
            live: 'Live',
            offline: 'Solo',
            reconnecting: 'Reconnecting',
            connecting: 'Connecting',
          }[status]
        }
      </span>
      <button type="button" onClick={() => void share()}>
        {copied ? 'Link copied' : room ? 'Copy room link' : 'Share room'}
      </button>
      {manual && (
        <input
          aria-label="Room link"
          value={manual}
          readOnly
          onFocus={(e) => e.target.select()}
        />
      )}
      {room && (
        <button
          type="button"
          className="collaboration-leave"
          onClick={() => enterRoom(null)}
        >
          Leave
        </button>
      )}
    </div>
  )
}
