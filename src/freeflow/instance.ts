import { diagramScale } from './canvas/sharedDiagram'
import { useMemo } from 'react'
import { useFreeflowStoreApi, type FlowStore, type Updater } from './store'
import type { Node, Edge, Viewport, Point, Rect } from './types'
import { deleteFlowElements } from './deletion'
import { boundsNode, internalRect, overlaps } from './lookup'
import { getNodesBounds, getViewportForBounds } from './utils'
export interface ViewportOptions {
  duration?: number
  ease?: (t: number) => number
  interpolate?: 'smooth' | 'linear'
}
export interface FitViewOptions extends ViewportOptions {
  padding?: import('./utils').Padding
  minZoom?: number
  maxZoom?: number
  includeHiddenNodes?: boolean
  nodes?: { id: string }[]
}
const animations = new WeakMap<FlowStore, { cancel: () => void }>()
const RHO = Math.SQRT2
const RHO2 = 2
const RHO4 = 4
const EPSILON2 = 1e-12

function easeCubicInOut(t: number): number {
  const u = t * 2
  return u <= 1 ? (u * u * u) / 2 : ((u - 2) * (u - 2) * (u - 2) + 2) / 2
}

function interpolateViewport(
  from: Viewport,
  to: Viewport,
  t: number,
  width: number,
  height: number,
  mode: 'smooth' | 'linear',
): Viewport {
  if (t <= 0) return { ...from }
  if (t >= 1) return { ...to }
  if (mode === 'linear') {
    return {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      zoom: from.zoom + (to.zoom - from.zoom) * t,
    }
  }
  const cx = width / 2
  const cy = height / 2
  const extentSize = Math.max(width, height) || 1
  const ux0 = (cx - from.x) / from.zoom
  const uy0 = (cy - from.y) / from.zoom
  const w0 = extentSize / from.zoom
  const ux1 = (cx - to.x) / to.zoom
  const uy1 = (cy - to.y) / to.zoom
  const w1 = extentSize / to.zoom
  const dx = ux1 - ux0
  const dy = uy1 - uy0
  const d2 = dx * dx + dy * dy
  let ux: number
  let uy: number
  let w: number
  if (d2 < EPSILON2) {
    const s = Math.log(w1 / w0) / RHO
    ux = ux0 + t * dx
    uy = uy0 + t * dy
    w = w0 * Math.exp(RHO * t * s)
  } else {
    const d1 = Math.sqrt(d2)
    const b0 = (w1 * w1 - w0 * w0 + RHO4 * d2) / (2 * w0 * RHO2 * d1)
    const b1 = (w1 * w1 - w0 * w0 - RHO4 * d2) / (2 * w1 * RHO2 * d1)
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0)
    const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1)
    const dr = r1 - r0
    if (Number.isNaN(dr) || dr === 0) {
      const s = Math.log(w1 / w0) / RHO
      ux = ux0 + t * dx
      uy = uy0 + t * dy
      w = w0 * Math.exp(RHO * t * s)
    } else {
      const s = (t * dr) / RHO
      const coshr0 = Math.cosh(r0)
      const u =
        (w0 / (RHO2 * d1)) * (coshr0 * Math.tanh(RHO * s + r0) - Math.sinh(r0))
      ux = ux0 + (u * dx) / d1
      uy = uy0 + (u * dy) / d1
      w = (w0 * coshr0) / Math.cosh(RHO * s + r0)
    }
  }
  const zoom = extentSize / w
  return {
    x: cx - ux * zoom,
    y: cy - uy * zoom,
    zoom,
  }
}
export function createInstance<N extends Node = Node, E extends Edge = Edge>(
  store: FlowStore,
) {
  const nodes = () => store.getState().nodes as N[],
    edges = () => store.getState().edges as E[]
  const setNodes = (update: Updater<N[]>) => {
    const apply = (current: Node[]) =>
      typeof update === 'function' ? update(current as N[]) : update
    store.setNodes(apply)
  }
  const setEdges = (update: Updater<E[]>) => {
    const apply = (current: Edge[]) =>
      typeof update === 'function' ? update(current as E[]) : update
    store.setEdges(apply)
  }
  const lookup = () => store.nodesStore.getState().nodeLookup
  const rectFor = (query: Node | { id: string } | Rect): Rect | undefined => {
    if ('id' in query) {
      const n = lookup().get(query.id)
      return n ? internalRect(n) : undefined
    }
    return query
  }
  const getNodeConnections = (params: {
    nodeId: string
    type?: 'source' | 'target'
    handleId?: string
  }) =>
    Array.from(
      store.edgesStore
        .getState()
        .connectionLookup.get(
          [params.nodeId, params.type, params.handleId]
            .filter(Boolean)
            .join('-'),
        )
        ?.values() ?? [],
    )
  const getViewport = () =>
    store.camera?.getViewport() ?? store.getState().viewport
  const setViewport = async (vp: Viewport, options: ViewportOptions = {}) => {
    const camera = store.camera
    if (!camera) return false
    animations.get(store)?.cancel()
    const previous = getViewport()
    const duration = options.duration ?? 0
    store.getState().onMoveStart?.(null, previous)
    if (duration <= 0) {
      camera.setViewport(vp)
      store.getState().onMoveEnd?.(null, getViewport())
      return true
    }
    const start = performance.now()
    const width = store.root?.clientWidth || store.getState().width || 0
    const height = store.root?.clientHeight || store.getState().height || 0
    const mode = options.interpolate ?? 'smooth'
    const ease = options.ease ?? easeCubicInOut
    return new Promise<boolean>((resolve) => {
      let frame = 0
      const cancel = () => {
        cancelAnimationFrame(frame)
        animations.delete(store)
        store.getState().onMoveEnd?.(null, getViewport())
        resolve(false)
      }
      animations.set(store, { cancel })
      function step(time: number) {
        const t = Math.min(1, Math.max(0, (time - start) / duration))
        const blend = ease(t)
        camera!.setViewport(
          interpolateViewport(previous, vp, blend, width, height, mode),
        )
        if (t >= 1) {
          animations.delete(store)
          store.getState().onMoveEnd?.(null, getViewport())
          resolve(true)
        } else frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    })
  }
  const setCenter = (
    x: number,
    y: number,
    options: ViewportOptions & { zoom?: number } = {},
  ) => {
    const zoom = options.zoom ?? getViewport().zoom
    return setViewport(
      {
        x:
          (store.root?.clientWidth || store.getState().width || 0) / 2 -
          x * zoom,
        y:
          (store.root?.clientHeight || store.getState().height || 0) / 2 -
          y * zoom,
        zoom,
      },
      options,
    )
  }
  const zoomTo = (zoom: number, options: ViewportOptions = {}) => {
    const vp = getViewport(),
      w = (store.root?.clientWidth || store.getState().width || 0) / 2,
      h = (store.root?.clientHeight || store.getState().height || 0) / 2
    return setCenter((w - vp.x) / vp.zoom, (h - vp.y) / vp.zoom, {
      ...options,
      zoom,
    })
  }
  const fitBounds = (rect: Rect, options: FitViewOptions = {}) =>
    setViewport(
      getViewportForBounds(
        rect,
        store.root?.clientWidth || store.getState().width || 0,
        store.root?.clientHeight || store.getState().height || 0,
        options.minZoom ??
          store.optionsStore.getState().minZoom ??
          store.getState().minZoom ??
          0.5,
        options.maxZoom ??
          store.optionsStore.getState().maxZoom ??
          store.getState().maxZoom ??
          2,
        options.padding ?? '5%',
      ),
      options,
    )
  const updateNode = (
    id: string,
    data: Partial<N> | ((n: N) => Partial<N>),
    options: { replace?: boolean } = {},
  ) =>
    setNodes((current) =>
      current.map((n) => {
        if (n.id !== id) return n
        const next = typeof data === 'function' ? data(n) : data
        return options.replace &&
          'id' in next &&
          'data' in next &&
          'position' in next
          ? (next as N)
          : { ...n, ...next }
      }),
    )
  const updateEdge = (
    id: string,
    data: Partial<E> | ((e: E) => Partial<E>),
    options: { replace?: boolean } = {},
  ) =>
    setEdges((current) =>
      current.map((e) => {
        if (e.id !== id) return e
        const next = typeof data === 'function' ? data(e) : data
        return options.replace &&
          'id' in next &&
          'source' in next &&
          'target' in next
          ? (next as E)
          : { ...e, ...next }
      }),
    )
  return {
    getInternalNode: (id: string) => lookup().get(id),
    getNodeConnections,
    changeParent: (nodeId: string, parentId: string | null) => {
      const n = lookup().get(nodeId),
        parent = parentId ? lookup().get(parentId) : undefined
      if (!n || (parentId && !parent))
        throw new Error('Cannot change parent of an unknown node')
      for (
        let current = parent;
        current;
        current = current.parentId ? lookup().get(current.parentId) : undefined
      ) {
        if (current.id === nodeId)
          throw new Error('Changing parent would create a cycle')
      }
      const origin = n.origin ?? store.getState().nodeOrigin ?? [0, 0]
      const position = {
        x:
          n.internals.positionAbsolute.x -
          (parent?.internals.positionAbsolute.x ?? 0) +
          (n.measured.width ?? 0) * origin[0],
        y:
          n.internals.positionAbsolute.y -
          (parent?.internals.positionAbsolute.y ?? 0) +
          (n.measured.height ?? 0) * origin[1],
      }
      setNodes((current) =>
        current.map((item) =>
          item.id === nodeId
            ? { ...item, parentId: parentId ?? undefined, position }
            : item,
        ),
      )
    },
    getIntersectingNodes: (
      query: Node | { id: string } | Rect,
      partially = true,
      subset: N[] = nodes(),
    ) => {
      const rect = rectFor(query)
      if (!rect) return []
      return subset.filter((n) => {
        if ('id' in query && n.id === query.id) return false
        const candidate = rectFor(n)
        return !!candidate && overlaps(rect, candidate, partially)
      })
    },
    isNodeIntersecting: (
      query: Node | { id: string } | Rect,
      rect: Rect,
      partially = true,
    ) => {
      const a = rectFor(query)
      return !!a && overlaps(a, rect, partially)
    },
    get viewportInitialized() {
      return !!store.camera
    },
    getNodes: nodes,
    getEdges: edges,
    setNodes,
    setEdges,
    updateNode,
    updateEdge,
    updateNodeData: (
      id: string,
      data: Partial<N['data']> | ((n: N) => Partial<N['data']>),
      options: { replace?: boolean } = {},
    ) =>
      setNodes((current) =>
        current.map((n) => {
          if (n.id !== id) return n
          const value = typeof data === 'function' ? data(n) : data
          return {
            ...n,
            data: options.replace ? value : { ...n.data, ...value },
          }
        }),
      ),
    updateEdgeData: (
      id: string,
      data:
        | Partial<NonNullable<E['data']>>
        | ((e: E) => Partial<NonNullable<E['data']>>),
      options: { replace?: boolean } = {},
    ) =>
      setEdges((current) =>
        current.map((e) => {
          if (e.id !== id) return e
          const value = typeof data === 'function' ? data(e) : data
          return {
            ...e,
            data: options.replace ? value : { ...e.data, ...value },
          }
        }),
      ),
    getNode: (id: string) => nodes().find((n) => n.id === id),
    getEdge: (id: string) => edges().find((e) => e.id === id),
    addNodes: (next: N | N[]) => setNodes((current) => current.concat(next)),
    addEdges: (next: E | E[]) => setEdges((current) => current.concat(next)),
    deleteElements: (input: {
      nodes?: { id: string }[]
      edges?: { id: string }[]
    }) => deleteFlowElements<N, E>(store, input),
    getViewport,
    setViewport,
    setCenter,
    zoomTo,
    getZoom: () => getViewport().zoom,
    zoomIn: (options?: ViewportOptions) =>
      zoomTo(getViewport().zoom * 1.2, options),
    zoomOut: (options?: ViewportOptions) =>
      zoomTo(getViewport().zoom / 1.2, options),
    fitBounds,
    fitView: async (options: FitViewOptions = {}) => {
      if (!store.camera) return false
      if (
        !(store.root?.clientWidth || store.getState().width) ||
        !(store.root?.clientHeight || store.getState().height)
      ) {
        store.getState().onMoveStart?.(null, getViewport())
        store.camera.fitView()
        store.getState().onMoveEnd?.(null, getViewport())
        return true
      }
      const ids = options.nodes && new Set(options.nodes.map((n) => n.id))
      const selected = Array.from(lookup().values())
        .filter(
          (n) =>
            (options.includeHiddenNodes || !n.hidden) &&
            (!ids || ids.has(n.id)),
        )
        .map(boundsNode)
      if (!selected.length) return false
      return fitBounds(getNodesBounds(selected), options)
    },
    screenToFlowPosition: (
      p: Point,
      options: { snapToGrid?: boolean; snapGrid?: [number, number] } = {},
    ) => {
      const vp = getViewport(),
        rect = store.root?.getBoundingClientRect()
      const scale = diagramScale(store.root)
      const x = ((p.x - (rect?.left ?? 0)) / scale - vp.x) / vp.zoom,
        y = ((p.y - (rect?.top ?? 0)) / scale - vp.y) / vp.zoom
      const [gx, gy] = options.snapGrid ?? [15, 15]
      return options.snapToGrid
        ? { x: Math.round(x / gx) * gx, y: Math.round(y / gy) * gy }
        : { x, y }
    },
    flowToScreenPosition: (p: Point) => {
      const vp = getViewport(),
        rect = store.root?.getBoundingClientRect()
      return {
        x:
          (p.x * vp.zoom + vp.x) * diagramScale(store.root) + (rect?.left ?? 0),
        y: (p.y * vp.zoom + vp.y) * diagramScale(store.root) + (rect?.top ?? 0),
      }
    },
    getNodesBounds: (items: (Node | { id: string } | string)[]) =>
      getNodesBounds(
        items.flatMap((item) => {
          const n = lookup().get(typeof item === 'string' ? item : item.id)
          return n ? [boundsNode(n)] : []
        }),
      ),
    toObject: () => ({
      nodes: nodes(),
      edges: edges(),
      viewport: getViewport(),
    }),
  }
}
export type FreeflowInstance<
  N extends Node = Node,
  E extends Edge = Edge,
> = ReturnType<typeof createInstance<N, E>>
export function useFreeflow<N extends Node = Node, E extends Edge = Edge>() {
  const store = useFreeflowStoreApi()
  return useMemo(() => createInstance<N, E>(store), [store])
}
