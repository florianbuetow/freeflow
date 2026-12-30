import { it, expect, vi } from 'vitest'
import { createFlowStore } from './store'
const a = { id: 'a', position: { x: 1, y: 2 }, data: { label: 'One' } },
  b = { ...a, id: 'b' },
  ab = { id: 'ab', source: 'a', target: 'b' }
const initial = {
  nodes: [a, b],
  edges: [ab],
  viewport: { x: 0, y: 0, zoom: 1 },
}
it('writes and subscribes to the node, edge, selection, connection and camera stores', () => {
  const store = createFlowStore(initial),
    listen = vi.fn(),
    stop = store.nodesStore.subscribe(listen)
  store.nodesStore.setState((s) => ({ nodes: s.nodes.slice(0, 1) }))
  expect(listen).toHaveBeenCalledOnce()
  expect(store.nodesStore.getInitialState().nodes).toHaveLength(2)
  stop()
  store.edgesStore.setState({ edges: [] })
  expect(store.edgesStore.getState().edgeLookup.size).toBe(0)
  store.viewportStore.setState({
    transform: [15, 20, 2],
    paneDragging: true,
    width: 240,
    height: 180,
  })
  expect(store.getState().viewport).toEqual({ x: 15, y: 20, zoom: 2 })
  store.selectionStore.setState({
    userSelectionRect: { x: 0, y: 0, width: 20, height: 30 },
  })
  expect(store.selectionStore.getState().userSelectionRect?.height).toBe(30)
  store.connectionStore.setState({
    connectionClickStartHandle: { nodeId: 'a', id: 'out', type: 'source' },
  })
  expect(store.connectionStore.getState().connectionClickStartHandle?.id).toBe(
    'out',
  )
  store.optionsStore.getState().cancelConnection()
  expect(store.connectionStore.getState().connectionClickStartHandle).toBeNull()
})
it('applies store actions to the graph, zoom limits and callbacks', async () => {
  const store = createFlowStore(initial),
    actions = store.optionsStore.getState()
  actions.addSelectedNodes(['a'])
  actions.addSelectedEdges(['ab'])
  expect(store.getState().nodes[0].selected).toBe(true)
  expect(store.getState().edges[0].selected).toBe(true)
  actions.resetSelectedElements()
  expect(store.getState().nodes[0].selected).toBe(false)
  actions.setMinZoom(0.3)
  actions.setMaxZoom(5)
  actions.setNodeExtent([
    [0, 0],
    [4, 5],
  ])
  actions.setTranslateExtent([
    [-1, -1],
    [5, 6],
  ])
  expect(store.optionsStore.getState().maxZoom).toBe(5)
  const positions = new Map([['a', { position: { x: 9, y: 11 } }]])
  actions.updateNodePositions(positions, true)
  expect(store.getState().nodes[0].position.x).toBe(9)
  actions.setDefaultNodesAndEdges([a], [])
  actions.setNodes([a, b])
  actions.setEdges([ab])
  const emit = vi.fn()
  store.optionsStore.setState({ onNodesChange: emit, onEdgesChange: emit })
  actions.emitNodeChanges([{ type: 'remove', id: 'a' }])
  actions.emitEdgeChanges([{ type: 'remove', id: 'ab' }])
  expect(emit).toHaveBeenCalledTimes(2)
  expect(await actions.panBy({ x: 1, y: 2 })).toBe(false)
  store.camera = {
    getViewport: () => store.getState().viewport,
    setViewport: vi.fn(),
    fitView: vi.fn(),
  }
  await actions.panBy({ x: 3, y: 7 })
  await actions.setCenter(3, 5, { zoom: 2 })
  expect(store.camera.setViewport).toHaveBeenCalledTimes(2)
  actions.reset()
  expect(store.getState()).toEqual(initial)
})

it('runs node and edge change middleware for store actions', () => {
  const store = createFlowStore(initial)
  const seen: string[] = []
  store.nodeMiddleware.add((changes) => {
    seen.push(...changes.map((c) => c.type))
    return changes
  })
  store.optionsStore.getState().addSelectedNodes(['a'])
  expect(seen).toEqual(['select'])
  expect(store.getState().nodes[0].selected).toBe(true)
})
