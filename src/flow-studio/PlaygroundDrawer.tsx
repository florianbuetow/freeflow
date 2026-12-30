import { useState } from 'react'
import type { ChatSession } from './types'

export interface PlaygroundDrawerProps {
  open: boolean
  title: string
  sessions: readonly ChatSession[]
  activeSessionId: string
  onSelectSession: (id: string) => void
  onCreateSession: () => void
  onSendMessage: (text: string) => Promise<void>
  onClose: () => void
}

export function PlaygroundDrawer({
  open,
  title,
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onSendMessage,
  onClose,
}: PlaygroundDrawerProps) {
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)

  if (!open) return null
  const activeSession =
    sessions.find((session) => session.id === activeSessionId) ?? sessions[0]

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || sending) return
    setInput('')
    setSending(true)
    try {
      await onSendMessage(trimmed)
    } finally {
      setSending(false)
    }
  }

  return (
    <aside
      className="ff-fs-properties"
      data-open="true"
      aria-label={title}
      style={{ borderLeft: '1px solid var(--ff-fs-border)' }}
    >
      <div className="ff-fs-properties__head">
        <strong>{title}</strong>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            className="ff-fs-chip-btn"
            onClick={onCreateSession}
          >
            + Session
          </button>
          <button type="button" className="ff-fs-chip-btn" onClick={onClose}>
            ×
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {sessions.map((session) => (
          <button
            key={session.id}
            type="button"
            className="ff-fs-chip-btn"
            aria-pressed={session.id === activeSession?.id}
            onClick={() => onSelectSession(session.id)}
          >
            {session.title}
          </button>
        ))}
      </div>

      <div className="ff-fs-properties__body">
        {activeSession && activeSession.messages.length === 0 && (
          <p className="ff-fs-field__hint">
            Send a test message to run the current workflow in this session.
          </p>
        )}
        {activeSession?.messages.map((msg) => (
          <div key={msg.id} className="ff-fs-field" data-chat-role={msg.role}>
            <strong style={{ fontSize: 11 }}>
              {msg.role === 'user' ? 'You' : 'Workflow'}
            </strong>
            <p style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap' }}>
              {msg.text}
            </p>
          </div>
        ))}
      </div>

      <form
        onSubmit={(event) => void handleSubmit(event)}
        style={{ display: 'flex', gap: 6 }}
      >
        <input
          className="ff-fs-input"
          aria-label="Playground message"
          placeholder="Ask or send test payload…"
          disabled={sending}
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <button
          type="submit"
          className="ff-fs-btn ff-fs-btn--primary"
          disabled={sending || !input.trim()}
        >
          Send
        </button>
      </form>
    </aside>
  )
}
