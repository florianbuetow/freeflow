import { statusLabels } from '../ui/statusLabels'
import { useMemo, useRef, useState } from 'react'
import { ScopedPortal } from '../ui/primitives'
import { assembleStepInputs } from './execution'
import type {
  ApprovalChoice,
  DecisionBranch,
  ApprovalDraft,
  ApprovalPrompt,
  RunLogEvent,
  NodeFieldDefinition,
  NodeRunState,
  NodeTypeDefinition,
  ResolveDecisionResult,
  ApprovalSubmission,
  VariableSuggestion,
  WorkflowNode,
} from './types'
import { validateNodeProperties } from './variables'

interface PropertiesFormProps {
  node: WorkflowNode
  definition: NodeTypeDefinition
  suggestions: readonly VariableSuggestion[]
  readOnly: boolean
  onChangeProperties: (patch: Record<string, unknown>) => void
  onChangeLabel: (label: string) => void
  onTogglePinField: (fieldKey: string) => void
  onToggleExposeInput: (fieldKey: string) => void
  onToggleFrozen: () => void
  onToggleToolMode: () => void
  onDeleteNode: () => void
}

function resolveFieldOptions(
  field: NodeFieldDefinition,
  values: Record<string, unknown>,
) {
  if (!field.options) return []
  return typeof field.options === 'function'
    ? field.options(values)
    : field.options
}

export function PropertiesForm({
  node,
  definition,
  suggestions,
  readOnly,
  onChangeProperties,
  onChangeLabel,
  onTogglePinField,
  onToggleExposeInput,
  onToggleFrozen,
  onToggleToolMode,
  onDeleteNode,
}: PropertiesFormProps) {
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const refreshSeqRef = useRef(0)
  const [varPopover, setVarPopover] = useState<{
    fieldKey: string
    top: number
    left: number
  } | null>(null)

  const handleRefreshFields = async (changedKey: string) => {
    if (!definition.resolveFields || readOnly) return
    const reqId = ++refreshSeqRef.current
    setRefreshing(true)
    try {
      const updates = await definition.resolveFields(values, changedKey)
      if (reqId !== refreshSeqRef.current) return
      if (updates && Object.keys(updates).length > 0) {
        onChangeProperties(updates)
      }
    } finally {
      if (reqId === refreshSeqRef.current) setRefreshing(false)
    }
  }
  const values = node.data.properties
  const pinnedSet = useMemo(
    () => new Set(node.data.pinnedFields ?? []),
    [node.data.pinnedFields],
  )
  const exposedSet = useMemo(
    () => new Set(node.data.exposedInputs ?? []),
    [node.data.exposedInputs],
  )
  const errors = useMemo(
    () => validateNodeProperties(definition.fields, values),
    [definition.fields, values],
  )
  const errorMap = useMemo(
    () => new Map(errors.map((err) => [err.fieldKey, err.message])),
    [errors],
  )

  const visibleFields = definition.fields.filter(
    (field) => !field.visibleWhen || field.visibleWhen(values),
  )
  const primaryFields = visibleFields.filter(
    (field) => field.placement !== 'advanced',
  )
  const advancedFields = visibleFields.filter(
    (field) => field.placement === 'advanced',
  )

  const renderField = (field: NodeFieldDefinition) => {
    const value = values[field.key]
    const error = errorMap.get(field.key)
    const isPinned = pinnedSet.has(field.key)
    const isExposed = exposedSet.has(field.key)

    return (
      <div
        key={field.key}
        className="ff-fs-field"
        data-field-type={field.kind}
        data-invalid={error ? 'true' : undefined}
        data-pinned={isPinned ? 'true' : undefined}
      >
        <div className="ff-fs-field__head">
          <label htmlFor={`fs-field-${node.id}-${field.key}`}>
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div className="ff-fs-field__actions">
            {field.allowPinToNode && !readOnly && (
              <button
                type="button"
                className="ff-fs-chip-btn"
                aria-pressed={isPinned}
                onClick={() => onTogglePinField(field.key)}
              >
                {isPinned ? 'Pinned' : 'Pin'}
              </button>
            )}
            {!readOnly && (
              <button
                type="button"
                className="ff-fs-chip-btn"
                aria-pressed={isExposed}
                onClick={() => onToggleExposeInput(field.key)}
              >
                API
              </button>
            )}
          </div>
        </div>

        {(field.kind === 'text' ||
          field.kind === 'secret' ||
          field.kind === 'date' ||
          field.kind === 'time' ||
          field.kind === 'datetime') && (
          <input
            id={`fs-field-${node.id}-${field.key}`}
            className="ff-fs-input"
            type={
              field.kind === 'date'
                ? 'date'
                : field.kind === 'time'
                  ? 'time'
                  : 'text'
            }
            disabled={readOnly}
            placeholder={field.placeholder}
            value={String(value ?? '')}
            onChange={(event) =>
              onChangeProperties({ [field.key]: event.target.value })
            }
          />
        )}

        {(field.kind === 'textarea' || field.kind === 'prompt') && (
          <>
            <textarea
              id={`fs-field-${node.id}-${field.key}`}
              className={
                field.kind === 'prompt'
                  ? 'ff-fs-textarea ff-fs-textarea--code'
                  : 'ff-fs-textarea'
              }
              rows={3}
              disabled={readOnly}
              placeholder={field.placeholder}
              value={String(value ?? '')}
              onChange={(event) => {
                const nextVal = event.target.value
                onChangeProperties({ [field.key]: nextVal })
                if (
                  field.kind === 'prompt' &&
                  suggestions.length > 0 &&
                  nextVal.endsWith('{{')
                ) {
                  const rect = event.currentTarget.getBoundingClientRect()
                  setVarPopover({
                    fieldKey: field.key,
                    top: Math.max(12, rect.bottom + 4),
                    left: Math.max(12, rect.left),
                  })
                } else if (varPopover?.fieldKey === field.key) {
                  setVarPopover(null)
                }
              }}
            />
            {field.kind === 'prompt' && suggestions.length > 0 && !readOnly && (
              <div
                className="ff-fs-var-chips"
                aria-label={`Insert variable into ${field.label}`}
              >
                {suggestions.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="ff-fs-chip-btn"
                    onClick={() =>
                      onChangeProperties({
                        [field.key]: `${String(value ?? '')}${item.expression}`,
                      })
                    }
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {(field.kind === 'number' || field.kind === 'slider') && (
          <input
            id={`fs-field-${node.id}-${field.key}`}
            className="ff-fs-input"
            type={field.kind === 'slider' ? 'range' : 'number'}
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            disabled={readOnly}
            value={Number(value ?? 0)}
            onChange={(event) =>
              onChangeProperties({ [field.key]: Number(event.target.value) })
            }
          />
        )}

        {field.kind === 'boolean' && (
          <input
            id={`fs-field-${node.id}-${field.key}`}
            type="checkbox"
            disabled={readOnly}
            checked={Boolean(value)}
            onChange={(event) =>
              onChangeProperties({ [field.key]: event.target.checked })
            }
          />
        )}

        {field.kind === 'select' && (
          <select
            id={`fs-field-${node.id}-${field.key}`}
            className="ff-fs-select"
            disabled={readOnly}
            value={String(value ?? '')}
            onChange={(event) =>
              onChangeProperties({ [field.key]: event.target.value })
            }
          >
            {resolveFieldOptions(field, values).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}

        {field.kind === 'keyValue' && (
          <div style={{ display: 'grid', gap: 6 }}>
            {((value as Array<{ key: string; value: string }>) ?? []).map(
              (row, index, rows) => (
                <div
                  key={index}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 4,
                  }}
                >
                  <input
                    className="ff-fs-input"
                    aria-label={`${field.label} key ${index + 1}`}
                    disabled={readOnly}
                    value={row.key}
                    onChange={(event) => {
                      const next = rows.map((r, i) =>
                        i === index ? { ...r, key: event.target.value } : r,
                      )
                      onChangeProperties({ [field.key]: next })
                    }}
                  />
                  <input
                    className="ff-fs-input"
                    aria-label={`${field.label} value ${index + 1}`}
                    disabled={readOnly}
                    value={row.value}
                    onChange={(event) => {
                      const next = rows.map((r, i) =>
                        i === index ? { ...r, value: event.target.value } : r,
                      )
                      onChangeProperties({ [field.key]: next })
                    }}
                  />
                </div>
              ),
            )}
          </div>
        )}

        {field.kind === 'branches' && (
          <div style={{ display: 'grid', gap: 6 }}>
            {((value as DecisionBranch[]) ?? []).map((branch, index, list) => (
              <div
                key={branch.id}
                style={{
                  display: 'grid',
                  gap: 4,
                  padding: 6,
                  border: '1px solid var(--ff-fs-border)',
                  borderRadius: 6,
                }}
              >
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    className="ff-fs-input"
                    aria-label={`Branch ${index + 1} label`}
                    disabled={readOnly}
                    value={branch.label}
                    onChange={(event) => {
                      const next = list.map((item) =>
                        item.id === branch.id
                          ? { ...item, label: event.target.value }
                          : item,
                      )
                      onChangeProperties({ [field.key]: next })
                    }}
                  />
                  {!readOnly && list.length > 1 && (
                    <button
                      type="button"
                      className="ff-fs-btn"
                      aria-label={`Remove branch ${branch.label}`}
                      onClick={() =>
                        onChangeProperties({
                          [field.key]: list.filter(
                            (item) => item.id !== branch.id,
                          ),
                        })
                      }
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            ))}
            {!readOnly && (
              <button
                type="button"
                className="ff-fs-btn"
                onClick={() => {
                  const list = (value as DecisionBranch[]) ?? []
                  const num = list.length + 1
                  onChangeProperties({
                    [field.key]: [
                      ...list,
                      {
                        id: `branch-${num}`,
                        label: `Branch ${num}`,
                        port: `branch-${num}`,
                        left: '{{step.trigger-1.requestedGpus}}',
                        operator: 'equals',
                        right: '0',
                      } satisfies DecisionBranch,
                    ],
                  })
                }}
              >
                + Add branch
              </button>
            )}
          </div>
        )}

        {field.kind === 'decisionActions' && (
          <div style={{ display: 'grid', gap: 6 }}>
            {((value as ApprovalPrompt | undefined)?.actions ?? []).map(
              (action: ApprovalChoice) => (
                <div
                  key={action.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 11.5,
                  }}
                >
                  <span>
                    <strong>{action.label}</strong> ({action.effect} →{' '}
                    <code>{action.port}</code>)
                  </span>
                  {action.requiresRationale && (
                    <span className="ff-fs-badge">Reason required</span>
                  )}
                </div>
              ),
            )}
          </div>
        )}

        {field.kind === 'table' && (
          <textarea
            id={`fs-field-${node.id}-${field.key}`}
            className="ff-fs-textarea ff-fs-textarea--code"
            rows={4}
            disabled={readOnly}
            placeholder={field.placeholder ?? '[{"column":"value"}]'}
            value={
              typeof value === 'string'
                ? value
                : JSON.stringify(Array.isArray(value) ? value : [], null, 2)
            }
            onChange={(event) => {
              const raw = event.target.value
              try {
                const parsed = JSON.parse(raw) as unknown
                onChangeProperties({
                  [field.key]: Array.isArray(parsed) ? parsed : raw,
                })
              } catch {
                onChangeProperties({ [field.key]: raw })
              }
            }}
          />
        )}

        {field.kind === 'outputSchema' && (
          <div style={{ display: 'grid', gap: 4 }}>
            {(
              (value as Array<{ key: string; label: string; type: string }>) ??
              []
            ).map((entry) => (
              <div
                key={entry.key}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 11.5,
                }}
              >
                <code>{entry.key}</code>
                <span>{entry.type}</span>
              </div>
            ))}
          </div>
        )}

        {field.description && (
          <p className="ff-fs-field__hint">{field.description}</p>
        )}
        {error && <p className="ff-fs-field__error">{error}</p>}
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="ff-fs-field">
        <div className="ff-fs-field__head">
          <label htmlFor={`fs-node-label-${node.id}`}>Step label</label>
          {!readOnly && (
            <div className="ff-fs-field__actions">
              {definition.resolveFields && (
                <button
                  type="button"
                  className="ff-fs-chip-btn"
                  disabled={refreshing}
                  onClick={() => void handleRefreshFields('manual')}
                >
                  {refreshing ? 'Refreshing…' : 'Refresh'}
                </button>
              )}
              {definition.supportsToolMode && (
                <button
                  type="button"
                  className="ff-fs-chip-btn"
                  aria-pressed={Boolean(node.data.toolMode)}
                  onClick={onToggleToolMode}
                >
                  {node.data.toolMode ? 'Tool ✓' : 'Tool'}
                </button>
              )}
              <button
                type="button"
                className="ff-fs-chip-btn"
                aria-pressed={Boolean(node.data.frozen)}
                onClick={onToggleFrozen}
              >
                {node.data.frozen ? 'Frozen' : 'Freeze'}
              </button>
              <button
                type="button"
                className="ff-fs-chip-btn"
                onClick={onDeleteNode}
              >
                Delete
              </button>
            </div>
          )}
        </div>
        <input
          id={`fs-node-label-${node.id}`}
          className="ff-fs-input"
          disabled={readOnly}
          value={node.data.label}
          onChange={(event) => onChangeLabel(event.target.value)}
        />
      </div>

      {primaryFields.map(renderField)}

      {advancedFields.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <button
            type="button"
            className="ff-fs-btn"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((open) => !open)}
          >
            {showAdvanced ? 'Hide' : 'Show'} advanced fields (
            {advancedFields.length})
          </button>
          {showAdvanced && advancedFields.map(renderField)}
        </div>
      )}

      {varPopover && suggestions.length > 0 && (
        <ScopedPortal>
          <menu
            className="ff-fs-var-popover"
            aria-label="Variable suggestions"
            style={{ top: varPopover.top, left: varPopover.left, margin: 0 }}
          >
            {suggestions.map((item) => (
              <li key={item.id} style={{ listStyle: 'none' }}>
                <button
                  type="button"
                  className="ff-fs-var-popover__item"
                  style={{ width: '100%' }}
                  onClick={() => {
                    const current = String(values[varPopover.fieldKey] ?? '')
                    const trimmed = current.endsWith('{{')
                      ? current.slice(0, -2)
                      : current
                    onChangeProperties({
                      [varPopover.fieldKey]: `${trimmed}${item.expression}`,
                    })
                    setVarPopover(null)
                  }}
                >
                  <span>{item.label}</span>
                  <code>{item.type}</code>
                </button>
              </li>
            ))}
          </menu>
        </ScopedPortal>
      )}
    </div>
  )
}

interface ApprovalPanelProps {
  executionId: string
  nodeId: string
  attempt: number
  request: ApprovalPrompt
  proposal: Record<string, unknown>
  savedDraft?: ApprovalDraft
  onSaveDraft: (draft: ApprovalDraft) => void
  onClearDraft: () => void
  onSubmit: (decision: ApprovalSubmission) => Promise<ResolveDecisionResult>
}

export function ApprovalPanel({
  executionId,
  nodeId,
  attempt,
  request,
  proposal,
  savedDraft,
  onSaveDraft,
  onClearDraft,
  onSubmit,
}: ApprovalPanelProps) {
  const [draft, setDraft] = useState<Record<string, unknown>>(() => {
    if (savedDraft) return savedDraft.values
    const initial: Record<string, unknown> = {}
    for (const field of request.fields) {
      initial[field.key] = proposal[field.key] ?? ''
    }
    return initial
  })
  const [reason, setReason] = useState(() => savedDraft?.reason ?? '')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const updateDraftField = (key: string, value: unknown) => {
    const next = { ...draft, [key]: value }
    setDraft(next)
    onSaveDraft({ values: next, reason })
  }

  const updateReason = (nextReason: string) => {
    setReason(nextReason)
    onSaveDraft({ values: draft, reason: nextReason })
  }

  const handleAction = async (action: ApprovalChoice) => {
    if (action.requiresRationale && !reason.trim()) {
      setFeedback(`Please enter a reason before choosing "${action.label}".`)
      return
    }
    const edits: Record<string, unknown> = {}
    if (action.effect === 'resume') {
      for (const field of request.fields) {
        if (field.readOnly) continue
        if (draft[field.key] !== proposal[field.key]) {
          edits[field.key] = draft[field.key]
        }
      }
    }
    setSubmitting(true)
    setFeedback(null)
    const result = await onSubmit({
      executionId,
      nodeId,
      attempt,
      action: action.id,
      ...(Object.keys(edits).length > 0 ? { edits } : {}),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    })
    setSubmitting(false)
    if (result.ok) {
      onClearDraft()
    } else {
      setFeedback(result.message)
    }
  }

  return (
    <section className="ff-fs-decision-card" aria-label={request.title}>
      <div>
        <strong style={{ fontSize: 13 }}>{request.title}</strong>
        {request.instructions && (
          <p className="ff-fs-field__hint">{request.instructions}</p>
        )}
      </div>

      {request.fields.map((field) => (
        <div key={field.key} className="ff-fs-field">
          <div className="ff-fs-field__head">
            <label htmlFor={`decision-${nodeId}-${field.key}`}>
              {field.label}
              {field.readOnly ? ' (read-only)' : ''}
            </label>
          </div>
          <input
            id={`decision-${nodeId}-${field.key}`}
            className="ff-fs-input"
            type={field.type === 'number' ? 'number' : 'text'}
            readOnly={field.readOnly}
            disabled={field.readOnly || submitting}
            value={String(draft[field.key] ?? '')}
            onChange={(event) =>
              updateDraftField(
                field.key,
                field.type === 'number'
                  ? Number(event.target.value)
                  : event.target.value,
              )
            }
          />
        </div>
      ))}

      <div className="ff-fs-field">
        <div className="ff-fs-field__head">
          <label htmlFor={`decision-reason-${nodeId}`}>
            Decision reason / note
          </label>
        </div>
        <textarea
          id={`decision-reason-${nodeId}`}
          className="ff-fs-textarea"
          rows={2}
          disabled={submitting}
          placeholder="Required for rejection; optional for approval"
          value={reason}
          onChange={(event) => updateReason(event.target.value)}
        />
      </div>

      {feedback && <p className="ff-fs-field__error">{feedback}</p>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {request.actions.map((action) => (
          <button
            key={action.id}
            type="button"
            disabled={submitting}
            className={
              action.effect === 'reject'
                ? 'ff-fs-btn ff-fs-btn--danger'
                : 'ff-fs-btn ff-fs-btn--primary'
            }
            onClick={() => void handleAction(action)}
          >
            {action.label}
          </button>
        ))}
      </div>
    </section>
  )
}

export function RunOutputInspector({
  nodeId,
  state,
  events,
}: {
  nodeId: string
  state: NodeRunState
  events: readonly RunLogEvent[]
}) {
  const [tab, setTab] = useState<'summary' | 'json' | 'table' | 'inputs'>(
    'summary',
  )
  const inputs = useMemo(
    () => assembleStepInputs(events, nodeId),
    [events, nodeId],
  )
  const tableRows = useMemo(() => {
    if (Array.isArray(state.output)) {
      return state.output.map((item, idx) => [String(idx), item] as const)
    }
    if (state.output && typeof state.output === 'object') {
      return Object.entries(state.output as Record<string, unknown>)
    }
    return []
  }, [state.output])

  return (
    <section aria-label="Step run output" style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <span className="ff-fs-badge" data-status={state.status}>
          {statusLabels[state.status]}
        </span>
        {state.durationMs !== undefined && (
          <span className="ff-fs-badge">{state.durationMs}ms</span>
        )}
        {state.tokenUsage && (
          <span className="ff-fs-badge">
            {state.tokenUsage.inputTokens}↑ / {state.tokenUsage.outputTokens}↓
            tok
          </span>
        )}
      </div>
      {state.skippedReason && (
        <p className="ff-fs-field__hint">
          Skipped ({state.skippedReason}
          {state.skippedBy ? ` by ${state.skippedBy}` : ''})
        </p>
      )}
      {state.error && (
        <p className="ff-fs-field__error">{state.error.message}</p>
      )}

      <div className="ff-fs-inspector-tabs" aria-label="Output view mode">
        {(
          [
            ['summary', 'Summary'],
            ['json', 'JSON'],
            ['table', 'Table'],
            ['inputs', 'Inputs'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className="ff-fs-chip-btn"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'summary' && state.output !== undefined && (
        <pre className="ff-fs-json-pre">
          {typeof state.output === 'string'
            ? state.output
            : JSON.stringify(state.output, null, 2)}
        </pre>
      )}

      {tab === 'json' && (
        <pre className="ff-fs-json-pre">
          {JSON.stringify(state.output ?? null, null, 2)}
        </pre>
      )}

      {tab === 'table' &&
        (tableRows.length > 0 ? (
          <table className="ff-fs-table">
            <thead>
              <tr>
                <th>Field</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map(([k, v]) => (
                <tr key={k}>
                  <td>
                    <code>{k}</code>
                  </td>
                  <td>
                    {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="ff-fs-field__hint">No tabular fields in output.</p>
        ))}

      {tab === 'inputs' && (
        <pre className="ff-fs-json-pre">{JSON.stringify(inputs, null, 2)}</pre>
      )}
    </section>
  )
}
