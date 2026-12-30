import { statusLabels } from '../ui/statusLabels'
import { useContext, type CSSProperties } from 'react'
import { Handle, Position, type NodeProps } from '../freeflow/index'
import { isTypedPortCompatible } from '../ui/graphPrimitives'
import { StickyNoteNode } from '../ui/primitives'
import { WorkflowNodeRuntimeContext } from './nodeRuntimeContext'
import type { DecisionBranch, ApprovalPrompt, WorkflowNode } from './types'

function formatTime(iso: string | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toTimeString().slice(0, 5)
}

export function WorkflowCanvasNode({
  id,
  data,
  selected,
}: NodeProps<WorkflowNode>) {
  const ctx = useContext(WorkflowNodeRuntimeContext)
  if (!ctx) {
    throw new Error('WorkflowCanvasNode must be rendered inside FlowStudio')
  }

  const def = ctx.nodeTypeMap.get(data.nodeType)
  const runState = ctx.runNodeStates[id]
  const status = runState?.status ?? 'idle'
  const isVertical = ctx.layoutDirection === 'DOWN'
  const targetPos = isVertical ? Position.Top : Position.Left
  const sourcePos = isVertical ? Position.Bottom : Position.Right

  const branches = Array.isArray(data.properties.branches)
    ? (data.properties.branches as DecisionBranch[])
    : []
  const approvalPrompt = data.properties.approvalPrompt as
    ApprovalPrompt | undefined
  const dynamicPorts = [
    ...branches.map((branch) => ({ id: branch.port, label: branch.label })),
    ...(approvalPrompt?.actions ?? []).map((action) => ({
      id: action.port,
      label: action.label,
    })),
  ]

  const pinnedFields = (def?.fields ?? []).filter((field) =>
    (data.pinnedFields ?? []).includes(field.key),
  )

  const inputPortType = def?.inputPortType ?? 'any'
  const outputPortType = data.toolMode ? 'tool' : (def?.outputPortType ?? 'any')
  const isTargetCompatible =
    ctx.activePortFilter !== null &&
    isTypedPortCompatible(ctx.activePortFilter, [inputPortType])
  const isTargetIncompatible =
    ctx.activePortFilter !== null && !isTargetCompatible

  const fullNode: WorkflowNode = {
    id,
    position: { x: 0, y: 0 },
    data,
    selected,
  }
  const visualizeOutput =
    data.nodeType === 'visualize' &&
    runState?.output &&
    typeof runState.output === 'object'
      ? (runState.output as {
          headline?: string
          displayMode?: string
          data?: unknown
        })
      : null

  const semanticKind =
    data.nodeType === 'trigger'
      ? 'trigger'
      : data.nodeType === 'ai-agent'
        ? 'worker'
        : data.nodeType === 'decision' || data.nodeType === 'human-review'
          ? 'gate'
          : data.nodeType === 'output' || data.nodeType === 'visualize'
            ? 'target'
            : 'task'

  return (
    <div
      className="ff-fs-node"
      data-measure-node=""
      data-node-type={data.nodeType}
      data-kind={semanticKind}
      data-accent={def?.accent ?? 'slate'}
      data-selected={selected ? 'true' : undefined}
      data-collapsed={data.collapsed ? 'true' : 'false'}
      data-frozen={data.frozen ? 'true' : undefined}
      data-tool-mode={data.toolMode ? 'true' : undefined}
      data-run-status={status !== 'idle' ? status : undefined}
      style={
        { '--ff-role': `var(--ff-th-role-${semanticKind})` } as CSSProperties
      }
    >
      {ctx.plugins.map((plugin) =>
        plugin.renderNodeOverlay ? (
          <div key={plugin.id}>
            {plugin.renderNodeOverlay(fullNode, runState)}
          </div>
        ) : null,
      )}

      {def?.deprecatedMessage && (
        <div
          className="ff-fs-badge"
          style={{ margin: '6px 10px 0', color: 'var(--ff-fs-status-waiting)' }}
        >
          Deprecated: {def.deprecatedMessage}
        </div>
      )}
      {!data.isStartNode && (
        <Handle
          id="in"
          type="target"
          position={targetPos}
          aria-label={`${data.label} input`}
          className="ff-fs-handle"
          data-port-type={inputPortType}
          data-compatible={isTargetCompatible ? 'true' : undefined}
          data-incompatible={isTargetIncompatible ? 'true' : undefined}
          onClick={() => ctx.onPortFilter(inputPortType)}
        />
      )}

      <header className="ff-fs-node__head">
        <span className="ff-fs-node__accent" aria-hidden="true" />
        <div className="ff-fs-node__title">
          <strong>{data.label}</strong>
          <small>
            {def?.label ?? data.nodeType}
            {data.toolMode ? ' · Tool' : ''}
          </small>
        </div>
        {!ctx.isRunMode && (
          <>
            <button
              type="button"
              className="nodrag ff-fs-chip-btn"
              aria-label={`Run up to ${data.label}`}
              onClick={(event) => {
                event.stopPropagation()
                ctx.onRunUpToNode(id)
              }}
            >
              ▶
            </button>
            <button
              type="button"
              className="nodrag ff-fs-chip-btn"
              aria-label={
                data.collapsed
                  ? `Expand ${data.label}`
                  : `Minimize ${data.label}`
              }
              onClick={(event) => {
                event.stopPropagation()
                ctx.onToggleCollapse(id)
              }}
            >
              {data.collapsed ? '+' : '−'}
            </button>
          </>
        )}
      </header>

      {!data.collapsed && (
        <div className="ff-fs-node__body">
          {pinnedFields.map((field) => (
            <div
              key={field.key}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span style={{ color: 'var(--ff-fs-text-muted)' }}>
                {field.label}
              </span>
              <strong
                style={{
                  maxWidth: 140,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {String(data.properties[field.key] ?? '—')}
              </strong>
            </div>
          ))}

          {visualizeOutput && (
            <div className="ff-fs-field">
              <strong>{visualizeOutput.headline || 'Visualization'}</strong>
              <pre className="ff-fs-json-pre">
                {JSON.stringify(visualizeOutput.data, null, 2)}
              </pre>
            </div>
          )}

          {def?.mutuallyExclusiveOutputs &&
            def.mutuallyExclusiveOutputs.length > 1 && (
              <div className="ff-fs-node__port-row">
                <label htmlFor={`out-select-${id}`}>Output</label>
                <select
                  id={`out-select-${id}`}
                  aria-label={`${data.label} active output`}
                  className="nodrag ff-fs-select"
                  style={{ width: 'auto', padding: '2px 6px' }}
                  disabled={ctx.isRunMode}
                  value={
                    data.selectedOutput ?? def.mutuallyExclusiveOutputs[0].value
                  }
                  onChange={(event) =>
                    ctx.onSelectOutput(id, event.target.value)
                  }
                >
                  {def.mutuallyExclusiveOutputs.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

          {dynamicPorts.length > 0 && (
            <div className="ff-fs-node__ports">
              {dynamicPorts.map((port) => (
                <div key={port.id} className="ff-fs-node__port-row">
                  <span>{port.label}</span>
                  <Handle
                    id={port.id}
                    type="source"
                    position={sourcePos}
                    aria-label={`${data.label} ${port.label} output`}
                    className="ff-fs-handle"
                    data-port-type={outputPortType}
                    onClick={() => ctx.onPortFilter(outputPortType)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {dynamicPorts.length === 0 && (
        <Handle
          id="out"
          type="source"
          position={sourcePos}
          aria-label={`${data.label} output`}
          className="ff-fs-handle"
          data-port-type={outputPortType}
          onClick={() => ctx.onPortFilter(outputPortType)}
        />
      )}

      {(status !== 'idle' || data.frozen) && (
        <footer className="ff-fs-node__footer">
          <span className="ff-fs-badge" data-status={status}>
            {status === 'waiting'
              ? `${statusLabels.waiting} · ${formatTime(runState?.pausedAt)}`
              : status !== 'idle'
                ? statusLabels[status]
                : statusLabels.frozen}
          </span>
          {runState?.durationMs !== undefined && (
            <span>{runState.durationMs}ms</span>
          )}
          {status === 'waiting' && (
            <button
              type="button"
              className="nodrag ff-fs-btn ff-fs-btn--primary"
              onClick={(event) => {
                event.stopPropagation()
                ctx.onSelectDecide(id)
              }}
            >
              Decide
            </button>
          )}
        </footer>
      )}
      {ctx.plugins.map((plugin) =>
        plugin.renderNodeFooter ? (
          <div key={plugin.id} className="ff-fs-node__footer">
            {plugin.renderNodeFooter(fullNode, runState)}
          </div>
        ) : null,
      )}
    </div>
  )
}

export function WorkflowStickyNote({ id, data }: NodeProps<WorkflowNode>) {
  const ctx = useContext(WorkflowNodeRuntimeContext)
  if (!ctx) {
    throw new Error('WorkflowStickyNote must be rendered inside FlowStudio')
  }
  return (
    <div className="ff-fs-sticky-note" data-measure-node="">
      <StickyNoteNode
        text={String(data.properties.text ?? '')}
        color={String(data.properties.color ?? '#fef3c7')}
        onChangeText={(text) => ctx.onUpdateNote(id, { text })}
        onChangeColor={(color) => ctx.onUpdateNote(id, { color })}
      />
    </div>
  )
}
