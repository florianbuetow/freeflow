import {
  importGraph,
  type FlowEdge,
  type FlowNode,
  type Graph,
} from '../freeflow/canvas/model.js'

interface EntityChanges<T> {
  fields?: Record<string, string[]>
  upsert: T[]
  remove: string[]
}

export interface VersionStamp {
  counter: number
  clientId: string
}

export interface GraphPatch {
  nodes: EntityChanges<FlowNode>
  edges: EntityChanges<FlowEdge>
  versions?: Record<string, VersionStamp>
}

export interface CollaborationEvent {
  type?: 'patch'
  version: number
  clientId: string
  patch: GraphPatch
  mutationId?: string
}

interface CollaborationResetEvent {
  type: 'snapshot'
  version: number
  graph: Graph
  clock?: number
}

export type CollaborationStreamEvent =
  CollaborationEvent | CollaborationResetEvent

export interface RoomSnapshot {
  version: number
  graph: Graph
  clock?: number
}

type Collection = 'nodes' | 'edges'

export function stampGraphPatch(
  patch: GraphPatch,
  stamp: VersionStamp,
): GraphPatch {
  const versions: Record<string, VersionStamp> = Object.create(null)
  stampChanges('nodes', patch.nodes, stamp, versions)
  stampChanges('edges', patch.edges, stamp, versions)
  return { ...patch, versions }
}

export function maximumPatchClock(patch: GraphPatch): number {
  return Math.max(
    0,
    ...Object.values(patch.versions ?? {}).map((stamp) => stamp.counter),
  )
}

export function effectiveVersionedPatch(
  previous: Graph,
  next: Graph,
  source: GraphPatch,
): GraphPatch {
  const effective = diffGraph(previous, next)
  if (!source.versions) return effective
  const template = stampGraphPatch(effective, {
    counter: 1,
    clientId: 'template',
  }).versions
  const versions: Record<string, VersionStamp> = Object.create(null)
  for (const key of Object.keys(template ?? {})) {
    const stamp = source.versions[key]
    if (!stamp) throw new Error('Effective patch is missing a source version')
    versions[key] = stamp
  }
  return { ...effective, versions }
}

export function assertPatchClient(patch: GraphPatch, clientId: string): void {
  if (
    patch.versions &&
    Object.values(patch.versions).some((stamp) => stamp.clientId !== clientId)
  ) {
    throw new Error('Patch version client does not match request client')
  }
}

export function applyVersionedGraphPatch(
  graph: Graph,
  patch: GraphPatch,
  currentVersions: Map<string, VersionStamp>,
): Graph {
  if (!patch.versions) return applyGraphPatch(graph, patch)
  const nextVersions = new Map(currentVersions)
  const nodes = filterChanges(
    'nodes',
    graph.nodes,
    patch.nodes,
    patch.versions,
    nextVersions,
  )
  const edges = filterChanges(
    'edges',
    graph.edges,
    patch.edges,
    patch.versions,
    nextVersions,
  )
  const next = applyGraphPatch(graph, { nodes, edges })
  currentVersions.clear()
  for (const [key, stamp] of nextVersions) currentVersions.set(key, stamp)
  return next
}

export function diffGraph(previous: Graph, next: Graph): GraphPatch {
  return {
    nodes: diffEntities(previous.nodes, next.nodes),
    edges: diffEntities(previous.edges, next.edges),
  }
}

export function patchIsEmpty(patch: GraphPatch): boolean {
  return (
    patch.nodes.upsert.length === 0 &&
    patch.nodes.remove.length === 0 &&
    patch.edges.upsert.length === 0 &&
    patch.edges.remove.length === 0
  )
}

export function applyGraphPatch(graph: Graph, patch: GraphPatch): Graph {
  return importGraph({
    nodes: applyEntities(graph.nodes, patch.nodes),
    edges: applyEntities(graph.edges, patch.edges),
  })
}

export function parseGraphPatch(value: unknown): GraphPatch {
  if (!isRecord(value)) throw new Error('Patch must be an object')
  const patch: GraphPatch = {
    nodes: parseEntityChanges(
      value.nodes,
      'nodes',
    ) as unknown as EntityChanges<FlowNode>,
    edges: parseEntityChanges(
      value.edges,
      'edges',
    ) as unknown as EntityChanges<FlowEdge>,
  }
  if (value.versions !== undefined) {
    patch.versions = parseVersions(value.versions)
    const expected = Object.keys(
      stampGraphPatch(
        { nodes: patch.nodes, edges: patch.edges },
        { counter: 1, clientId: 'validation' },
      ).versions ?? {},
    ).sort()
    const received = Object.keys(patch.versions).sort()
    if (
      expected.length !== received.length ||
      expected.some((key, index) => key !== received[index])
    ) {
      throw new Error('Patch versions do not match changed fields')
    }
  }
  return patch
}

function stampChanges<T extends { id: string }>(
  collection: Collection,
  changes: EntityChanges<T>,
  stamp: VersionStamp,
  versions: Record<string, VersionStamp>,
): void {
  for (const entity of changes.upsert) {
    versions[versionKey(collection, entity.id, 'entity')] = stamp
    const fields = changes.fields?.[entity.id] ?? Object.keys(entity)
    for (const field of fields) {
      versions[versionKey(collection, entity.id, `field:${field}`)] = stamp
    }
  }
  for (const id of changes.remove) {
    versions[versionKey(collection, id, 'entity')] = stamp
    versions[versionKey(collection, id, 'remove')] = stamp
  }
}

function filterChanges<T extends { id: string }>(
  collection: Collection,
  current: T[],
  changes: EntityChanges<T>,
  versions: Record<string, VersionStamp>,
  currentVersions: Map<string, VersionStamp>,
): EntityChanges<T> {
  const existing = new Set(current.map((entity) => entity.id))
  const fields: Record<string, string[]> = Object.create(null)
  const upsert = changes.upsert.filter((entity) => {
    const entityStamp = versions[versionKey(collection, entity.id, 'entity')]
    if (!entityStamp) return false
    const previousEntity = currentVersions.get(
      versionKey(collection, entity.id, 'entity'),
    )
    const removal = currentVersions.get(
      versionKey(collection, entity.id, 'remove'),
    )
    if (compareStamp(entityStamp, removal) < 0) return false
    if (compareStamp(entityStamp, previousEntity) >= 0) {
      setVersion(
        currentVersions,
        versionKey(collection, entity.id, 'entity'),
        entityStamp,
      )
    }
    if (!existing.has(entity.id)) {
      for (const field of Object.keys(entity)) {
        setVersion(
          currentVersions,
          versionKey(collection, entity.id, `field:${field}`),
          entityStamp,
        )
      }
      return true
    }
    const changedFields = changes.fields?.[entity.id] ?? Object.keys(entity)
    const accepted = changedFields.filter((field) => {
      const stamp =
        versions[versionKey(collection, entity.id, `field:${field}`)]
      if (
        !stamp ||
        compareStamp(
          stamp,
          currentVersions.get(
            versionKey(collection, entity.id, `field:${field}`),
          ),
        ) < 0
      )
        return false
      setVersion(
        currentVersions,
        versionKey(collection, entity.id, `field:${field}`),
        stamp,
      )
      return true
    })
    if (accepted.length === 0) return false
    fields[entity.id] = accepted
    return true
  })
  const remove = changes.remove.filter((id) => {
    const stamp = versions[versionKey(collection, id, 'remove')]
    if (
      !stamp ||
      compareStamp(
        stamp,
        currentVersions.get(versionKey(collection, id, 'entity')),
      ) < 0
    )
      return false
    setVersion(currentVersions, versionKey(collection, id, 'entity'), stamp)
    setVersion(currentVersions, versionKey(collection, id, 'remove'), stamp)
    return true
  })
  return { fields, upsert, remove }
}

function versionKey(collection: Collection, id: string, part: string): string {
  return JSON.stringify([collection, id, part])
}

function compareStamp(
  left: VersionStamp,
  right: VersionStamp | undefined,
): number {
  if (!right) return 1
  return left.counter === right.counter
    ? left.clientId.localeCompare(right.clientId)
    : left.counter - right.counter
}

function setVersion(
  versions: Map<string, VersionStamp>,
  key: string,
  stamp: VersionStamp,
): void {
  versions.delete(key)
  versions.set(key, stamp)
}

function parseVersions(value: unknown): Record<string, VersionStamp> {
  if (!isRecord(value) || Array.isArray(value))
    throw new Error('Patch versions must be an object')
  const versions: Record<string, VersionStamp> = Object.create(null)
  for (const [key, stamp] of Object.entries(value)) {
    if (
      !isRecord(stamp) ||
      !Number.isSafeInteger(stamp.counter) ||
      Number(stamp.counter) < 1 ||
      typeof stamp.clientId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(stamp.clientId)
    )
      throw new Error('Patch version is invalid')
    versions[key] = {
      counter: Number(stamp.counter),
      clientId: stamp.clientId,
    }
  }
  return versions
}

function diffEntities<T extends { id: string }>(
  previous: T[],
  next: T[],
): EntityChanges<T> {
  const before = new Map(previous.map((entity) => [entity.id, entity]))
  const after = new Set(next.map((entity) => entity.id))
  const fields: Record<string, string[]> = Object.create(null)
  for (const item of next) {
    const old = before.get(item.id)
    if (!old) continue
    const keys = new Set([...Object.keys(old), ...Object.keys(item)])
    const changed = [...keys].filter(
      (k) =>
        JSON.stringify(old[k as keyof T]) !==
        JSON.stringify(item[k as keyof T]),
    )
    if (changed.length) fields[item.id] = changed
  }
  return {
    fields,
    upsert: next.filter((entity) => {
      const current = before.get(entity.id)
      return (
        current === undefined ||
        JSON.stringify(current) !== JSON.stringify(entity)
      )
    }),
    remove: previous
      .filter((entity) => !after.has(entity.id))
      .map((entity) => entity.id),
  }
}

function applyEntities<T extends { id: string }>(
  current: T[],
  changes: EntityChanges<T>,
): T[] {
  const removed = new Set(changes.remove)
  const upserts = new Map(changes.upsert.map((entity) => [entity.id, entity]))
  const existing = new Set(current.map((entity) => entity.id))
  return [
    ...current
      .filter((entity) => !removed.has(entity.id))
      .map((entity) => {
        const next = upserts.get(entity.id)
        if (!next) return entity
        const keys =
          changes.fields && Object.hasOwn(changes.fields, entity.id)
            ? changes.fields[entity.id]
            : undefined
        if (!keys) return { ...next }
        const merged = { ...entity }
        for (const key of keys) {
          if (Object.hasOwn(next, key))
            Reflect.set(merged, key, Reflect.get(next, key))
          else Reflect.deleteProperty(merged, key)
        }
        return merged
      }),
    ...changes.upsert
      .filter(
        (entity) =>
          !existing.has(entity.id) &&
          !(changes.fields && Object.hasOwn(changes.fields, entity.id)),
      )
      .map((entity) => ({ ...entity })),
  ]
}

function parseEntityChanges(
  value: unknown,
  path: string,
): EntityChanges<Record<string, unknown> & { id: string }> {
  if (
    !isRecord(value) ||
    !Array.isArray(value.upsert) ||
    !Array.isArray(value.remove)
  ) {
    throw new Error(`${path} changes must contain upsert and remove arrays`)
  }
  for (const [index, entity] of value.upsert.entries()) {
    if (
      !isRecord(entity) ||
      typeof entity.id !== 'string' ||
      entity.id.length === 0
    ) {
      throw new Error(`${path}.upsert[${index}] must have an id`)
    }
  }
  for (const [index, id] of value.remove.entries()) {
    if (typeof id !== 'string' || id.length === 0) {
      throw new Error(`${path}.remove[${index}] must be a non-empty string`)
    }
  }
  const upsertIds = value.upsert.map((entity) => entity.id)
  const removeIds = value.remove as string[]
  if (new Set(upsertIds).size !== upsertIds.length) {
    throw new Error(`${path}.upsert contains duplicate ids`)
  }
  if (new Set(removeIds).size !== removeIds.length) {
    throw new Error(`${path}.remove contains duplicate ids`)
  }
  if (removeIds.some((id) => upsertIds.includes(id))) {
    throw new Error(`${path} cannot remove and upsert the same id`)
  }
  const fields: Record<string, string[]> = Object.create(null)
  if (value.fields !== undefined) {
    if (!isRecord(value.fields) || Array.isArray(value.fields)) {
      throw new Error('Invalid changed fields')
    }
    for (const [id, keys] of Object.entries(value.fields)) {
      if (
        !upsertIds.includes(id) ||
        !Array.isArray(keys) ||
        keys.length === 0 ||
        new Set(keys).size !== keys.length ||
        keys.some(
          (k) =>
            typeof k !== 'string' ||
            ['__proto__', 'constructor', 'prototype', 'id'].includes(k),
        )
      )
        throw new Error('Invalid changed fields')
      fields[id] = keys
    }
  }
  return { fields, upsert: value.upsert, remove: value.remove }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
