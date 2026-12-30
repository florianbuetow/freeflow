import type { Edge, EdgeChange, Node, NodeChange } from './types'
import { applyEdgeChanges, applyNodeChanges } from './utils'

type Change =
  | { type: string; id: string }
  | { type: 'add'; item: { id: string }; index?: number }

function isAddition<C extends Change>(
  change: C,
): change is C & { type: 'add'; item: { id: string }; index?: number } {
  return change.type === 'add' && 'item' in change
}

function elementId(change: Change): string | undefined {
  return 'id' in change ? change.id : undefined
}

class Changeset<C extends Change> implements Iterable<C> {
  private readonly changes = new Map<string, C[]>()
  private readonly additions = new Map<string, Extract<C, { type: 'add' }>>()
  private readonly order: C[] = []

  constructor(initial: Iterable<C> = []) {
    this.add(Array.from(initial))
  }

  add(change: C | C[]): void {
    for (const item of Array.isArray(change) ? change : [change]) {
      if (isAddition(item)) {
        const previous = this.additions.get(item.item.id)
        if (previous) {
          const prevIndex = this.order.indexOf(previous)
          if (prevIndex >= 0) this.order.splice(prevIndex, 1)
        }
        this.additions.set(item.item.id, item as Extract<C, { type: 'add' }>)
        this.order.push(item)
      } else {
        const id = elementId(item)
        if (id !== undefined) {
          this.changes.set(id, [...(this.changes.get(id) ?? []), item])
          this.order.push(item)
        }
      }
    }
  }

  remove(change: C): void {
    if (isAddition(change)) {
      if (this.additions.get(change.item.id) === change) {
        this.additions.delete(change.item.id)
        const orderIndex = this.order.indexOf(change)
        if (orderIndex >= 0) this.order.splice(orderIndex, 1)
      }
      return
    }
    const id = elementId(change)
    if (id === undefined) return
    const current = this.changes.get(id)
    if (!current) return
    const index = current.indexOf(change)
    if (index < 0) return
    current.splice(index, 1)
    if (current.length === 0) this.changes.delete(id)
    const orderIndex = this.order.indexOf(change)
    if (orderIndex >= 0) this.order.splice(orderIndex, 1)
  }

  getForElement(id: string): C[] {
    return [...(this.changes.get(id) ?? [])]
  }

  removeForElement(id: string): void {
    const removed = this.changes.get(id)
    if (removed) {
      const removedSet = new Set(removed)
      for (let i = this.order.length - 1; i >= 0; i -= 1) {
        if (removedSet.has(this.order[i])) this.order.splice(i, 1)
      }
    }
    this.changes.delete(id)
  }

  clear(): void {
    this.changes.clear()
    this.additions.clear()
    this.order.length = 0
  }

  isEmpty(): boolean {
    return this.changes.size === 0 && this.additions.size === 0
  }

  getNewElements(): Array<Extract<C, { type: 'add' }>['item']> {
    return [...this.additions.values()].map((change) => change.item)
  }

  toArray(): C[] {
    return [...this]
  }

  getByType<T extends C['type']>(type: T): Array<Extract<C, { type: T }>> {
    return this.toArray().filter(
      (change): change is Extract<C, { type: T }> => change.type === type,
    )
  }

  protected orderedForApply(): C[] {
    return [...this.order]
  }

  [Symbol.iterator](): Iterator<C> {
    return [
      ...(this.additions.values() as MapIterator<C>),
      ...[...this.changes.values()].flat(),
    ][Symbol.iterator]()
  }
}

export class NodeChangeset<N extends Node = Node> extends Changeset<
  NodeChange<N>
> {
  getForNode(id: string): NodeChange<N>[] {
    return this.getForElement(id)
  }

  removeForNode(id: string): void {
    this.removeForElement(id)
  }

  getNewNodes(): N[] {
    return this.getNewElements() as N[]
  }

  applyTo(nodes: N[]): N[] {
    return applyNodeChanges(this.orderedForApply(), nodes)
  }
}

export class EdgeChangeset<E extends Edge = Edge> extends Changeset<
  EdgeChange<E>
> {
  getForEdge(id: string): EdgeChange<E>[] {
    return this.getForElement(id)
  }

  removeForEdge(id: string): void {
    this.removeForElement(id)
  }

  getNewEdges(): E[] {
    return this.getNewElements() as E[]
  }

  applyTo(edges: E[]): E[] {
    return applyEdgeChanges(this.orderedForApply(), edges)
  }
}
