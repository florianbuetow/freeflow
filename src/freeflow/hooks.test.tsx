import { act, fireEvent, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { FlowContext, createFlowStore } from './store'
import * as hooks from './hooks'
import { createInstance } from './instance'
const a = {
  id: 'a',
  data: { label: 'Root' },
  position: { x: 10, y: 15 },
  width: 100,
  height: 100,
}
const b = {
  ...a,
  id: 'b',
  parentId: 'a',
  position: { x: 20, y: 25 },
  width: 15,
  height: 20,
}
function setup() {
  const store = createFlowStore({
    nodes: [a, b],
    edges: [{ id: 'ab', source: 'a', sourceHandle: 'out', target: 'b' }],
    viewport: { x: 0, y: 0, zoom: 1 },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <FlowContext.Provider value={store}>{children}</FlowContext.Provider>
  )
  return { store, wrapper }
}
it('tracks nested geometry, data and live connections through stores and hooks', () => {
  const { store, wrapper } = setup(),
    connected = vi.fn(),
    disconnected = vi.fn()
  const result = renderHook(
    () => ({
      parent: hooks.useInternalNode('a'),
      children: hooks.useInternalNodes(['b', 'missing']),
      initialized: hooks.useNodesInitialized(),
      all: hooks.useNodesInitialized({ includeHiddenNodes: true }),
      values: hooks.useNodesData(['a', 'b']),
      value: hooks.useNodesData('missing'),
      conn: hooks.useNodeConnections({
        id: 'a',
        handleType: 'source',
        handleId: 'out',
        onConnect: connected,
        onDisconnect: disconnected,
      }),
      lookup: hooks.useEdgesStore(),
      options: hooks.useOptionsStore(),
      selected: hooks.useSelectionStore(),
      camera: hooks.useViewportStore(),
      drawing: hooks.useConnection(),
      equal: hooks.useEqualSelector(
        (s: number) => [s],
        (x, y) => x[0] === y[0],
      ),
    }),
    { wrapper },
  ).result
  const current = result.current
  expect(current.children[0].internals.positionAbsolute).toEqual({
    x: 30,
    y: 40,
  })
  expect(current.value).toBeNull()
  expect(current.values).toHaveLength(2)
  expect(current.initialized && current.all).toBe(true)
  expect(current.conn[0].edgeId).toBe('ab')
  expect(connected).toHaveBeenCalledOnce()
  expect(current.camera.transform).toEqual([0, 0, 1])
  expect(current.drawing.inProgress).toBe(false)
  expect(current.equal(1)).toBe(current.equal(1))
  const api = createInstance(store)
  expect(api.getIntersectingNodes(a)).toEqual([b])
  expect(
    api.isNodeIntersecting(
      { id: 'missing' },
      { x: 0, y: 0, height: 1, width: 1 },
    ),
  ).toBe(false)
  expect(
    api.getNodeConnections({ nodeId: 'a', type: 'source', handleId: 'out' }),
  ).toHaveLength(1)
  expect(api.getNodesBounds(['b'])).toEqual({
    x: 30,
    y: 40,
    width: 15,
    height: 20,
  })
  act(() => store.setState({ edges: [] }))
  expect(disconnected).toHaveBeenCalledOnce()
  expect(result.current.conn).toHaveLength(0)
})
it('subscribes to selection, viewport gestures and keyboard chords', () => {
  vi.useFakeTimers()
  try {
    const { store, wrapper } = setup(),
      onChange = vi.fn(),
      onStart = vi.fn(),
      onEnd = vi.fn(),
      selection = vi.fn()
    const key = renderHook(
      () => {
        hooks.useOnSelectionChange({ onChange: selection })
        hooks.useOnViewportChange({ onStart, onEnd, onChange })
        return hooks.useKeyPress('Control+k')
      },
      { wrapper },
    )
    act(() => {
      store.setState({ nodes: [{ ...a, selected: true }, b] })
      store.setState({ viewport: { x: 10, y: 20, zoom: 2 } })
      store.setState({ viewport: { x: 11, y: 20, zoom: 2 } })
      vi.advanceTimersByTime(110)
    })
    expect(selection).toHaveBeenLastCalledWith({
      nodes: [{ ...a, selected: true }],
      edges: [],
    })
    expect(onStart).toHaveBeenCalledOnce()
    expect(onEnd).toHaveBeenCalledOnce()
    expect(onChange).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(key.result.current).toBe(true)
    fireEvent.keyUp(document, { key: 'k' })
    expect(key.result.current).toBe(false)
  } finally {
    vi.useRealTimers()
  }
})
it('registers middleware for the lifetime of the mounted flow consumer', () => {
  const { store, wrapper } = setup(),
    nodes = vi.fn((changes) => changes),
    edges = vi.fn((changes) => changes)
  const component = renderHook(
    () => {
      hooks.experimental_useOnNodesChangeMiddleware(nodes)
      hooks.experimental_useOnEdgesChangeMiddleware(edges)
      return hooks.useUpdateNodeInternals()
    },
    { wrapper },
  )
  for (const fn of store.nodeMiddleware)
    fn([{ type: 'select', id: 'a', selected: true }])
  for (const fn of store.edgeMiddleware) fn([{ type: 'remove', id: 'ab' }])
  expect(nodes).toHaveBeenCalledOnce()
  expect(edges).toHaveBeenCalledOnce()
  act(() => component.result.current(['a', 'b']))
  store.root = document.createElement('div')
  const el = document.createElement('div')
  el.className = 'flow-node'
  el.dataset.canvasNode = 'b'
  Object.defineProperties(el, {
    offsetWidth: { value: 81 },
    offsetHeight: { value: 29 },
  })
  store.root.append(el)
  act(() => component.result.current('b'))
  expect(store.getState().nodes[1].measured).toEqual({ width: 81, height: 29 })
  component.unmount()
  expect(store.nodeMiddleware.size).toBe(0)
  expect(store.edgeMiddleware.size).toBe(0)
})
it('preserves shallow-equal selector results without hiding data changes', () => {
  const { result } = renderHook(() => hooks.useShallow((x: unknown) => x)),
    select = result.current
  for (const [a, b] of [
    [{ value: 3 }, { value: 3 }],
    [[3], [3]],
    [new Map([['k', 1]]), new Map([['k', 1]])],
    [new Set([1, 2]), new Set([2, 1])],
  ]) {
    expect(select(a)).toBe(a)
    expect(select(b)).toBe(a)
  }
  const prev = select(new Map([['x', 1]]))
  expect(select(new Map([['x', 2]]))).not.toBe(prev)
  expect(select(null)).toBeNull()
  expect(select('text')).toBe('text')
})
it('handles shortcut alternatives, modifier keys, editable fields, and lost focus', () => {
  const target = document.createElement('div'),
    input = document.createElement('input')
  target.append(input)
  const key = renderHook(() =>
    hooks.useKeyPress(['Meta+KeyB', 'Alt+a', 'Shift+x'], {
      target,
      preventDefault: true,
    }),
  )
  fireEvent.keyDown(input, { key: 'b', code: 'KeyB' })
  expect(key.result.current).toBe(false)
  fireEvent.keyDown(input, { key: 'b', code: 'KeyB', metaKey: true })
  expect(key.result.current).toBe(true)
  fireEvent.blur(window)
  expect(key.result.current).toBe(false)
  fireEvent.keyDown(input, { key: 'a', altKey: true })
  expect(key.result.current).toBe(true)
  fireEvent.keyUp(input, { key: 'a' })
  fireEvent.keyDown(target, { key: 'x', shiftKey: true })
  expect(key.result.current).toBe(true)
  key.unmount()
  const disabled = renderHook(() => hooks.useKeyPress(null))
  fireEvent.keyDown(document, { key: 'a' })
  expect(disabled.result.current).toBe(false)
})
it('changes data subscriptions when the requested node changes without a store update', () => {
  const { wrapper, store } = setup()
  const hook = renderHook(({ id }) => hooks.useNodesData(id), {
    wrapper,
    initialProps: { id: 'a' },
  })
  expect(hook.result.current?.id).toBe('a')
  hook.rerender({ id: 'b' })
  expect(hook.result.current?.id).toBe('b')
  const prev = hook.result.current
  act(() => store.setState({ viewport: { x: 1, y: 2, zoom: 1 } }))
  expect(hook.result.current).toBe(prev)
})
it('notifies both ends of a reconnected handle while retaining the edge id', () => {
  const { wrapper, store } = setup(),
    connected = vi.fn(),
    disconnected = vi.fn()
  renderHook(
    () =>
      hooks.useNodeConnections({
        id: 'a',
        onConnect: connected,
        onDisconnect: disconnected,
      }),
    { wrapper },
  )
  act(() =>
    store.setState({
      edges: [{ ...store.getState().edges[0], sourceHandle: 'new' }],
    }),
  )
  expect(disconnected).toHaveBeenLastCalledWith([
    expect.objectContaining({ sourceHandle: 'out' }),
  ])
  expect(connected).toHaveBeenLastCalledWith([
    expect.objectContaining({ sourceHandle: 'new' }),
  ])
})
