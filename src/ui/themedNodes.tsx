import type { CSSProperties, ReactNode } from 'react'
import {
  Handle,
  Position,
  type NodeProps,
  type ThemeNodeKind,
  type ThemeNodeStatus,
} from '../freeflow'

export interface ThemedCardNodeData extends Record<string, unknown> {
  kind: Exclude<ThemeNodeKind, 'gate'>
  title: string
  subtitle?: string
  status?: ThemeNodeStatus
  meta?: string
  icon?: ReactNode
}

export interface ThemedDecisionNodeData extends Record<string, unknown> {
  title: string
}

export interface ThemedLaneNodeData extends Record<string, unknown> {
  title: string
}

export interface ThemedNoteNodeData extends Record<string, unknown> {
  title: string
  body: string
}

const STATUS_BADGE: Record<ThemeNodeStatus, readonly [string, string]> = {
  active: ['Active', '--ff-th-status-active'],
  warning: ['Attention', '--ff-th-status-warning'],
  standby: ['Standby', '--ff-th-status-standby'],
}

function RoleGlyph({ kind }: { kind: Exclude<ThemeNodeKind, 'gate'> }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === 'trigger' ? (
        <>
          <rect x={4} y={4} width={16} height={16} rx={3} />
          <line x1={8} y1={9} x2={16} y2={9} />
          <line x1={8} y1={13} x2={13} y2={13} />
          <circle cx={15.5} cy={15.5} r={1.2} fill="currentColor" />
        </>
      ) : null}
      {kind === 'task' ? (
        <>
          <polygon points="12 3 19.5 7.5 19.5 16.5 12 21 4.5 16.5 4.5 7.5" />
          <circle cx={12} cy={12} r={2.8} />
        </>
      ) : null}
      {kind === 'data' ? (
        <>
          <ellipse cx={12} cy={6.5} rx={7} ry={2.7} />
          <path d="M5 6.5v11c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7v-11" />
          <path d="M5 12c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7" />
        </>
      ) : null}
      {kind === 'worker' ? (
        <>
          <rect x={5} y={7} width={14} height={11} rx={2.5} />
          <line x1={12} y1={3.5} x2={12} y2={7} />
          <circle cx={9.5} cy={12.5} r={1} fill="currentColor" />
          <circle cx={14.5} cy={12.5} r={1} fill="currentColor" />
        </>
      ) : null}
      {kind === 'ai' ? (
        <>
          <polygon points="12 3.5 14.4 9.6 20.5 12 14.4 14.4 12 20.5 9.6 14.4 3.5 12 9.6 9.6" />
          <circle cx={12} cy={12} r={1.5} fill="currentColor" />
        </>
      ) : null}
      {kind === 'verify' ? (
        <>
          <path d="M12 3.5L19 6.5v5.3c0 4.2-2.9 7.3-7 8.7-4.1-1.4-7-4.5-7-8.7V6.5z" />
          <polyline points="8.8 12.2 11 14.4 15.4 9.8" />
        </>
      ) : null}
      {kind === 'target' ? (
        <>
          <path d="M14 5h5v5" />
          <line x1={10} y1={14} x2={19} y2={5} />
          <path d="M18 13v5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18V7.5A1.5 1.5 0 0 1 5.5 6H11" />
        </>
      ) : null}
    </svg>
  )
}

function CardinalPorts() {
  return (
    <>
      <Handle id="in-left" type="target" position={Position.Left} />
      <Handle id="in-top" type="target" position={Position.Top} />
      <Handle id="out-right" type="source" position={Position.Right} />
      <Handle id="out-bottom" type="source" position={Position.Bottom} />
    </>
  )
}

export function ThemedCardNode({ data }: NodeProps) {
  const typed = data as ThemedCardNodeData
  const status = typed.status ?? 'active'
  const [badgeText, badgeToken] = STATUS_BADGE[status]
  const roleStyle = {
    '--ff-role': `var(--ff-th-role-${typed.kind})`,
  } as CSSProperties
  const badgeStyle = { '--ff-badge': `var(${badgeToken})` } as CSSProperties

  return (
    <div className="ff-themed-node" data-kind={typed.kind} style={roleStyle}>
      <CardinalPorts />
      <article className="ff-themed-card">
        <header className="ff-themed-card__head">
          <span className="ff-themed-card__icon">
            {typed.icon ?? <RoleGlyph kind={typed.kind} />}
          </span>
          <div className="ff-themed-card__body">
            <h3 className="ff-themed-card__title">{typed.title}</h3>
            {typed.subtitle ? (
              <p className="ff-themed-card__sub">{typed.subtitle}</p>
            ) : null}
          </div>
        </header>
        <footer className="ff-themed-card__foot">
          <span className="ff-themed-pill" style={badgeStyle}>
            {badgeText}
          </span>
          <span>{typed.meta ?? ''}</span>
        </footer>
      </article>
    </div>
  )
}

export function ThemedDecisionNode({ data }: NodeProps) {
  const typed = data as ThemedDecisionNodeData
  const style = { '--ff-role': 'var(--ff-th-role-gate)' } as CSSProperties
  return (
    <div className="ff-themed-node" data-kind="gate" style={style}>
      <CardinalPorts />
      <div className="ff-themed-decision" style={style}>
        <div className="ff-themed-decision__diamond" />
        <span className="ff-themed-decision__label">{typed.title}</span>
      </div>
    </div>
  )
}

export function ThemedLaneNode({ data }: NodeProps) {
  const typed = data as ThemedLaneNodeData
  return (
    <section className="ff-themed-lane" aria-label={typed.title}>
      <span className="ff-themed-lane__title">{typed.title}</span>
    </section>
  )
}

export function ThemedNoteNode({ data }: NodeProps) {
  const typed = data as ThemedNoteNodeData
  return (
    <aside className="ff-themed-note">
      <h4 className="ff-themed-note__title">{typed.title}</h4>
      <p className="ff-themed-note__copy">{typed.body}</p>
    </aside>
  )
}
