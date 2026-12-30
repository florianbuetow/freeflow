import type { Node } from './types'

export function resolveSelectedNodes<N extends Node>(
  selectedItems: readonly { id: string }[],
  originals: ReadonlyMap<string, N>,
): N[] {
  return selectedItems.flatMap((selected) => {
    const original = originals.get(selected.id)
    return original ? [original] : []
  })
}

export function isNodeDraggable<N extends Node>(
  node: N | undefined,
  locked: boolean,
  globalDraggable: boolean | undefined,
): boolean {
  return !locked && globalDraggable !== false && node?.draggable !== false
}

export function isNodeConnectable<N extends Node>(
  node: N | undefined,
  locked: boolean,
  globalConnectable: boolean | undefined,
): boolean {
  return !locked && globalConnectable !== false && node?.connectable !== false
}
