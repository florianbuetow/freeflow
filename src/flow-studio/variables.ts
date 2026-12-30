import { ERROR_PORT_ID } from './mapping'
import type {
  FieldValidationError,
  NodeFieldDefinition,
  NodeOutputField,
  NodeTypeDefinition,
  VariableSuggestion,
  WorkflowEdge,
  WorkflowNode,
} from './types'

const WHOLE_BINDING_PATTERN =
  /^\{\{\s*(env|input|step|vars)\.[a-zA-Z0-9_.-]+(?:\s*\?\?\s*'[^']*')?\s*\}\}$/
const EXPRESSION_PATTERN = /\{\{([^}]+)\}\}/g
const BINDING_PATTERN =
  /^\s*(env|input|step|vars)\.([a-zA-Z0-9_.-]+?)(?:\s*\?\?\s*'([^']*)')?\s*$/

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^\d{2}:\d{2}$/
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

export interface UpstreamAncestor {
  nodeId: string
  sourceHandle?: string
}

export function getUpstreamAncestors(
  nodeId: string,
  edges: readonly WorkflowEdge[],
): UpstreamAncestor[] {
  const incomingByTarget = new Map<string, WorkflowEdge[]>()
  for (const edge of edges) {
    const list = incomingByTarget.get(edge.target) ?? []
    list.push(edge)
    incomingByTarget.set(edge.target, list)
  }

  const visited = new Set<string>([nodeId])
  const queue: string[] = [nodeId]
  const ancestors: UpstreamAncestor[] = []

  while (queue.length > 0) {
    const current = queue.shift()!
    for (const edge of incomingByTarget.get(current) ?? []) {
      ancestors.push({
        nodeId: edge.source,
        sourceHandle: edge.sourceHandle ?? undefined,
      })
      if (!visited.has(edge.source)) {
        visited.add(edge.source)
        queue.push(edge.source)
      }
    }
  }
  return ancestors
}

function outputMatchesHandle(
  field: NodeOutputField,
  sourceHandle: string | undefined,
): boolean {
  if (field.handleId) return field.handleId === sourceHandle
  const bucket = field.handleBucket ?? 'success'
  if (bucket === 'settled') return true
  const isErrorHandle =
    sourceHandle !== undefined &&
    (sourceHandle === ERROR_PORT_ID ||
      sourceHandle.toLowerCase().includes('error'))
  return bucket === 'error' ? isErrorHandle : !isErrorHandle
}

function dynamicOutputSchemaFields(node: WorkflowNode): NodeOutputField[] {
  const raw = node.data.properties.outputSchema
  if (!Array.isArray(raw)) return []
  const result: NodeOutputField[] = []
  for (const entry of raw) {
    if (
      entry &&
      typeof entry === 'object' &&
      typeof (entry as { key?: unknown }).key === 'string' &&
      (entry as { key: string }).key.trim()
    ) {
      const typed = entry as {
        key: string
        label?: string
        type?: NodeOutputField['type']
      }
      result.push({
        key: typed.key.trim(),
        label: typed.label?.trim() || typed.key.trim(),
        type: typed.type ?? 'string',
        handleBucket: 'success',
      })
    }
  }
  return result
}

export function collectVariableSuggestions(params: {
  nodeId: string
  nodes: readonly WorkflowNode[]
  edges: readonly WorkflowEdge[]
  nodeTypes: readonly NodeTypeDefinition[]
  envVars: Record<string, string>
}): VariableSuggestion[] {
  const { nodeId, nodes, edges, nodeTypes, envVars } = params
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  const typeMap = new Map(nodeTypes.map((def) => [def.type, def]))
  const suggestions: VariableSuggestion[] = []
  const seen = new Set<string>()

  const push = (item: VariableSuggestion) => {
    if (seen.has(item.id)) return
    seen.add(item.id)
    suggestions.push(item)
  }

  for (const key of Object.keys(envVars)) {
    push({
      id: `env.${key}`,
      expression: `{{env.${key}}}`,
      label: key,
      group: 'Environment variables',
      type: 'string',
    })
  }

  for (const ancestor of getUpstreamAncestors(nodeId, edges)) {
    const sourceNode = nodeMap.get(ancestor.nodeId)
    if (!sourceNode) continue
    const def = typeMap.get(sourceNode.data.nodeType)
    const fields = [
      ...(def?.outputSchema ?? []),
      ...dynamicOutputSchemaFields(sourceNode),
    ]
    for (const field of fields) {
      if (!outputMatchesHandle(field, ancestor.sourceHandle)) continue
      const expr = `{{step.${sourceNode.id}.${field.key}}}`
      push({
        id: `step.${sourceNode.id}.${field.key}`,
        expression: expr,
        label: `${sourceNode.data.label}.${field.label}`,
        group: sourceNode.data.label,
        type: field.type,
      })
    }
  }

  return suggestions
}

function lookupPropertyPath(
  source: unknown,
  pathSegments: readonly string[],
): unknown {
  return pathSegments.reduce<unknown>((current, key) => {
    if (current === null || typeof current !== 'object') return undefined
    const descriptor = Object.getOwnPropertyDescriptor(current, key)
    return descriptor ? descriptor.value : undefined
  }, source)
}

export interface TemplateContext {
  env: Record<string, string>
  input: Record<string, unknown>
  step: Record<string, unknown>
  vars: Record<string, unknown>
}

export function resolveTemplate(
  template: string,
  context: TemplateContext,
): string {
  return template.replace(EXPRESSION_PATTERN, (_match, rawInner: string) => {
    const parsed = BINDING_PATTERN.exec(rawInner)
    if (!parsed) {
      throw new Error(`Malformed template expression "{{${rawInner}}}"`)
    }
    const [, namespace, path, fallback] = parsed
    const scope = context[namespace as keyof TemplateContext]
    const resolved = lookupPropertyPath(scope, path.split('.'))
    if (resolved === undefined || resolved === null) {
      if (fallback !== undefined) return fallback
      throw new Error(
        `Unresolved template reference "{{${namespace}.${path}}}"`,
      )
    }
    return typeof resolved === 'object'
      ? JSON.stringify(resolved)
      : String(resolved)
  })
}

export function isWholeVariableReference(value: unknown): boolean {
  return typeof value === 'string' && WHOLE_BINDING_PATTERN.test(value.trim())
}

export function isValidWallTime(
  kind: 'date' | 'time' | 'datetime',
  value: string,
): boolean {
  if (kind === 'date') return DATE_RE.test(value)
  if (kind === 'time') return TIME_RE.test(value)
  return DATETIME_RE.test(value)
}

export function validateNodeProperties(
  fields: readonly NodeFieldDefinition[],
  values: Record<string, unknown>,
): FieldValidationError[] {
  const errors: FieldValidationError[] = []
  for (const field of fields) {
    if (field.visibleWhen && !field.visibleWhen(values)) continue
    const value = values[field.key]
    const isEmpty =
      value === undefined ||
      value === null ||
      (typeof value === 'string' && value.trim() === '')

    if (field.required && isEmpty) {
      errors.push({
        fieldKey: field.key,
        message: `${field.label} is required`,
      })
      continue
    }
    if (isEmpty || isWholeVariableReference(value)) continue

    if (
      (field.kind === 'number' || field.kind === 'slider') &&
      (typeof value !== 'number' || Number.isNaN(value))
    ) {
      errors.push({
        fieldKey: field.key,
        message: `${field.label} must be a number`,
      })
    }

    if (
      (field.kind === 'date' ||
        field.kind === 'time' ||
        field.kind === 'datetime') &&
      (typeof value !== 'string' || !isValidWallTime(field.kind, value))
    ) {
      errors.push({
        fieldKey: field.key,
        message: `${field.label} must be a valid ${field.kind}`,
      })
    }
  }
  return errors
}
