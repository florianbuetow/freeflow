import { useCallback, useEffect, useRef, useState } from 'react'
import {
  useEdges,
  useNodes,
  useFreeflowStoreApi,
  useStore,
  type NodesStore,
  type EdgesStore,
  type SelectionStore,
  type ViewportStore,
  type ConnectionStore,
  type ConnectionState,
} from './store'
import type { Node, Edge, Viewport } from './types'
import type { InternalNode, NodeConnection } from './lookup'
import { useNodeId } from './nodeContext'
function identity<T>(value: T) {
  return value
}
export function useNodesStore<T = NodesStore>(
  selector: (s: NodesStore) => T = identity as (s: NodesStore) => T,
) {
  const api = useFreeflowStoreApi()
  return useStore(() => selector(api.nodesStore.getState()))
}
export function useEdgesStore<T = EdgesStore>(
  selector: (s: EdgesStore) => T = identity as (s: EdgesStore) => T,
) {
  const api = useFreeflowStoreApi()
  return useStore(() => selector(api.edgesStore.getState()))
}
export function useViewportStore<T = ViewportStore>(
  selector: (s: ViewportStore) => T = identity as (s: ViewportStore) => T,
) {
  const api = useFreeflowStoreApi()
  return useStore(() => selector(api.viewportStore.getState()))
}
export function useSelectionStore<T = SelectionStore>(
  selector: (s: SelectionStore) => T = identity as (s: SelectionStore) => T,
) {
  const api = useFreeflowStoreApi()
  return useStore(() => selector(api.selectionStore.getState()))
}
export function useConnectionStore<
  N extends Node = Node,
  T = ConnectionStore<N>,
>(
  selector: (s: ConnectionStore<N>) => T = identity as (
    s: ConnectionStore<N>,
  ) => T,
) {
  const api = useFreeflowStoreApi<N>()
  return useStore(() => selector(api.connectionStore.getState()))
}
export function useConnection<N extends Node = Node, T = ConnectionState<N>>(
  selector: (s: ConnectionState<N>) => T = identity as (
    s: ConnectionState<N>,
  ) => T,
) {
  return useConnectionStore<N, T>((s) => selector(s.connection))
}
type Options = ReturnType<
  ReturnType<typeof useFreeflowStoreApi>['optionsStore']['getState']
>
export function useOptionsStore<T = Options>(
  selector: (s: Options) => T = identity as (s: Options) => T,
) {
  const api = useFreeflowStoreApi()
  return useStore(() => selector(api.optionsStore.getState()))
}
export function useInternalNode<N extends Node = Node>(id: string) {
  return useNodesStore((s) => s.nodeLookup.get(id)) as
    InternalNode<N> | undefined
}
export function useInternalNodes<N extends Node = Node>(
  ids: readonly string[],
) {
  return useNodesStore(
    useShallow((s: NodesStore) =>
      ids.flatMap((id) => s.nodeLookup.get(id) ?? []),
    ),
  ) as InternalNode<N>[]
}
export function useNodesInitialized(
  options: { includeHiddenNodes?: boolean } = {},
) {
  return useNodesStore((s) =>
    options.includeHiddenNodes
      ? s.nodes.length > 0 &&
        Array.from(s.nodeLookup.values()).every(
          (n) =>
            n.measured.width !== undefined && n.measured.height !== undefined,
        )
      : s.nodesInitialized,
  )
}
export function useNodesData<N extends Node = Node>(
  ids: string,
): Pick<N, 'id' | 'type' | 'data'> | null
export function useNodesData<N extends Node = Node>(
  ids: string[],
): Pick<N, 'id' | 'type' | 'data'>[]
export function useNodesData<N extends Node = Node>(
  ids: string | string[],
): Pick<N, 'id' | 'type' | 'data'> | Pick<N, 'id' | 'type' | 'data'>[] | null {
  type Data = Pick<N, 'id' | 'type' | 'data'>
  const matches = useNodesStore(
    useEqualSelector(
      (s: NodesStore) => {
        const keys = typeof ids === 'string' ? [ids] : ids
        return keys.flatMap((id) => {
          const n = s.nodeLookup.get(id)?.internals.userNode as N | undefined
          return n ? [{ id: n.id, type: n.type, data: n.data } as Data] : []
        })
      },
      (a, b) =>
        a.length === b.length &&
        a.every(
          (n, i) =>
            n.id === b[i].id && n.type === b[i].type && n.data === b[i].data,
        ),
    ),
  )
  return typeof ids === 'string' ? (matches[0] ?? null) : matches
}
export function useOnSelectionChange({
  onChange,
}: {
  onChange: (selection: { nodes: Node[]; edges: Edge[] }) => void
}) {
  const nodes = useNodes(),
    edges = useEdges(),
    previous = useRef(''),
    callback = useRef(onChange)
  useEffect(() => {
    callback.current = onChange
  }, [onChange])
  useEffect(() => {
    const selection = {
        nodes: nodes.filter((n) => n.selected),
        edges: edges.filter((e) => e.selected),
      },
      key = JSON.stringify([
        selection.nodes.map((n) => n.id),
        selection.edges.map((e) => e.id),
      ])
    if (key !== previous.current) {
      previous.current = key
      callback.current(selection)
    }
  }, [nodes, edges])
}
export function useOnViewportChange(callbacks: {
  onStart?: (v: Viewport) => void
  onChange?: (v: Viewport) => void
  onEnd?: (v: Viewport) => void
}) {
  const store = useFreeflowStoreApi(),
    latest = useRef(callbacks)
  useEffect(() => {
    latest.current = callbacks
  }, [callbacks])
  useEffect(() => {
    let previous = store.getState().viewport,
      timer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = store.subscribe(() => {
      const vp = store.getState().viewport
      if (vp === previous) return
      previous = vp
      if (timer === undefined) latest.current.onStart?.(vp)
      latest.current.onChange?.(vp)
      clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        latest.current.onEnd?.(vp)
      }, 100)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [store])
}
export function useKeyPress(
  keyCode: string | string[] | null,
  options: {
    target?: Window | Document | HTMLElement
    actInsideInputWithModifier?: boolean
    preventDefault?: boolean
  } = {},
) {
  const [active, setActive] = useState(false),
    keys = Array.isArray(keyCode) ? keyCode.join('|') : keyCode
  const {
    target,
    actInsideInputWithModifier = true,
    preventDefault = false,
  } = options
  useEffect(() => {
    if (!keys) return
    const surface = target ?? document,
      pressed = new Set<string>(),
      chords = keys
        .toLowerCase()
        .split('|')
        .map((s) => s.split('+'))
    const listen = (raw: Event) => {
      const e = raw as KeyboardEvent
      if (
        e.type === 'keydown' &&
        e.target instanceof Element &&
        e.target.closest('input,textarea,select,[contenteditable=true]') &&
        !(actInsideInputWithModifier && (e.ctrlKey || e.metaKey || e.altKey))
      )
        return
      const key = e.key.toLowerCase(),
        code = e.code?.toLowerCase()
      if (e.type === 'keydown') {
        pressed.add(key)
        if (code) pressed.add(code)
      } else {
        pressed.delete(key)
        if (code) pressed.delete(code)
      }
      const matched = chords.some((chord) =>
        chord.every(
          (k) =>
            pressed.has(k) ||
            (k === 'control' && e.ctrlKey) ||
            (k === 'meta' && e.metaKey) ||
            (k === 'shift' && e.shiftKey) ||
            (k === 'alt' && e.altKey),
        ),
      )
      if (matched && preventDefault) e.preventDefault()
      setActive(matched)
    }
    const reset = () => {
      pressed.clear()
      setActive(false)
    }
    surface.addEventListener('keydown', listen)
    surface.addEventListener('keyup', listen)
    window.addEventListener('blur', reset)
    return () => {
      surface.removeEventListener('keydown', listen)
      surface.removeEventListener('keyup', listen)
      window.removeEventListener('blur', reset)
    }
  }, [keys, target, actInsideInputWithModifier, preventDefault])
  return active
}
export function useEqualSelector<S, U>(
  selector: (state: S) => U,
  isEqual: (a: U, b: U) => boolean = Object.is,
) {
  const cache = useRef<{ value: U } | null>(null)
  return useCallback(
    (state: S) => {
      const next = selector(state)
      if (cache.current && isEqual(cache.current.value, next))
        return cache.current.value
      cache.current = { value: next }
      return next
    },
    [selector, isEqual],
  )
}
export function useNodeConnections(
  params: {
    id?: string
    handleType?: 'source' | 'target'
    handleId?: string
    onConnect?: (connections: NodeConnection[]) => void
    onDisconnect?: (connections: NodeConnection[]) => void
  } = {},
) {
  const contextId = useNodeId()
  const { id = contextId, handleType, handleId } = params
  const same = (a: NodeConnection, b: NodeConnection) =>
    a.edgeId === b.edgeId &&
    a.source === b.source &&
    a.target === b.target &&
    a.sourceHandle === b.sourceHandle &&
    a.targetHandle === b.targetHandle
  const connections = useEdgesStore(
    useEqualSelector(
      (s: EdgesStore) =>
        Array.from(
          s.connectionLookup
            .get(
              [id, handleType, handleType ? handleId : null]
                .filter(Boolean)
                .join('-'),
            )
            ?.values() ?? [],
        ),
      (a, b) => a.length === b.length && a.every((c, i) => same(c, b[i])),
    ),
  )
  const previous = useRef<NodeConnection[]>([])
  useEffect(() => {
    const old = previous.current
    previous.current = connections
    const added = connections.filter((c) => !old.some((o) => same(o, c))),
      removed = old.filter((c) => !connections.some((o) => same(o, c)))
    if (added.length) params.onConnect?.(added)
    if (removed.length) params.onDisconnect?.(removed)
  }, [connections, params])
  return connections
}

export function useUpdateNodeInternals() {
  const store = useFreeflowStoreApi()
  return useCallback(
    (ids: string | string[]) => {
      store.setState({
        internalsVersion: (store.getState().internalsVersion ?? 0) + 1,
      })
      const selected = new Set(typeof ids === 'string' ? [ids] : ids)
      const root = store.root
      if (!root) return
      const surface = root.querySelector(':scope > [data-graph-surface]')
      const byId = new Map(
        Array.from(root.querySelectorAll<HTMLElement>('.flow-node'))
          .filter((el) => el.closest('[data-graph-surface]') === surface)
          .map((el) => [el.dataset.canvasNode, el]),
      )
      const nodes = store.getState().nodes.map((n) => {
        const el = byId.get(n.id)
        if (!selected.has(n.id) || !el) return n
        return {
          ...n,
          measured: { width: el.offsetWidth, height: el.offsetHeight },
        }
      })
      store.setNodes(nodes)
    },
    [store],
  )
}

function useNodeChangeMiddleware<N extends Node = Node>(
  fn: (
    changes: import('./types').NodeChange<N>[],
  ) => import('./types').NodeChange<N>[],
) {
  const store = useFreeflowStoreApi()
  useEffect(() => {
    const wrapped = (changes: import('./types').NodeChange[]) =>
      fn(changes as import('./types').NodeChange<N>[])
    store.nodeMiddleware.add(wrapped)
    return () => {
      store.nodeMiddleware.delete(wrapped)
    }
  }, [fn, store])
}
function useEdgeChangeMiddleware<E extends Edge = Edge>(
  fn: (
    changes: import('./types').EdgeChange<E>[],
  ) => import('./types').EdgeChange<E>[],
) {
  const store = useFreeflowStoreApi()
  useEffect(() => {
    const wrapped = (changes: import('./types').EdgeChange[]) =>
      fn(changes as import('./types').EdgeChange<E>[])
    store.edgeMiddleware.add(wrapped)
    return () => {
      store.edgeMiddleware.delete(wrapped)
    }
  }, [fn, store])
}
export function useShallow<S, U>(selector: (s: S) => U) {
  return useEqualSelector(selector, (a, b) => {
    if (Object.is(a, b)) return true
    if (
      !a ||
      !b ||
      typeof a !== 'object' ||
      typeof b !== 'object' ||
      Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)
    )
      return false
    if (a instanceof Map && b instanceof Map)
      return (
        a.size === b.size &&
        Array.from(a).every(([k, v]) => b.has(k) && Object.is(v, b.get(k)))
      )
    if (a instanceof Set && b instanceof Set)
      return a.size === b.size && Array.from(a).every((v) => b.has(v))
    const keys = Object.keys(a)
    return (
      keys.length === Object.keys(b).length &&
      keys.every(
        (k) =>
          Object.hasOwn(b, k) &&
          Object.is(Reflect.get(a, k), Reflect.get(b, k)),
      )
    )
  })
}

export {
  useNodeChangeMiddleware as experimental_useOnNodesChangeMiddleware,
  useEdgeChangeMiddleware as experimental_useOnEdgesChangeMiddleware,
}
