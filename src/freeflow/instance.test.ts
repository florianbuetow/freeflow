import { expect, it, vi } from 'vitest'
import { createInstance } from './instance'
import { createFlowStore } from './store'
it('settles interrupted viewport promises and reaches the replacement target', async () => {
  const store = createFlowStore({
    nodes: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  })
  store.camera = {
    getViewport: () => store.getState().viewport,
    setViewport: (vp) => store.setState({ viewport: vp }),
    fitView: vi.fn(),
  }
  const api = createInstance(store),
    callbacks: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    callbacks.push(fn)
    return callbacks.length
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const first = api.setViewport({ x: 20, y: 10, zoom: 2 }, { duration: 100 })
  const second = api.setViewport(
    { x: 40, y: 30, zoom: 1.5 },
    { duration: 200, interpolate: 'linear' },
  )
  expect(await first).toBe(false)
  callbacks.at(-1)!(performance.now() + 220)
  expect(await second).toBe(true)
  expect(api.getViewport()).toEqual({ x: 40, y: 30, zoom: 1.5 })
  vi.unstubAllGlobals()
})
it('fits and reparents nodes with a custom origin without counting the offset twice', async () => {
  const node = {
    id: 'a',
    position: { x: 400, y: 150 },
    origin: [0.5, 0.5] as [number, number],
    width: 800,
    height: 300,
    data: {},
  }
  const store = createFlowStore({
    nodes: [node],
    edges: [],
    width: 1000,
    height: 500,
    viewport: { x: 0, y: 0, zoom: 1 },
  })
  store.camera = {
    getViewport: () => store.getState().viewport,
    setViewport: (vp) => store.setState({ viewport: vp }),
    fitView: vi.fn(),
  }
  const api = createInstance(store)
  expect(api.getNodesBounds(['a'])).toEqual({
    x: 0,
    y: 0,
    width: 800,
    height: 300,
  })
  await api.fitView()
  expect(api.getViewport()).toEqual({ x: 50, y: 81.25, zoom: 1.125 })
  await api.fitView({ padding: 20 })
  expect(api.getViewport()).toEqual({ x: 20, y: 70, zoom: 1.2 })
})

it('matches D3 zoom interpolation for smooth camera travel and linear interpolation separately', async () => {
  const events: {
    phase: 'start' | 'move' | 'end'
    event: unknown
    vp: { x: number; y: number; zoom: number }
  }[] = []
  const store = createFlowStore({
    nodes: [
      {
        id: 'far',
        position: { x: 1600, y: 900 },
        width: 200,
        height: 100,
        data: {},
      },
    ],
    edges: [],
    width: 800,
    height: 600,
    viewport: { x: 0, y: 0, zoom: 1.5 },
    onMoveStart: (event, vp) => events.push({ phase: 'start', event, vp }),
    onMove: (event, vp) => events.push({ phase: 'move', event, vp }),
    onMoveEnd: (event, vp) => events.push({ phase: 'end', event, vp }),
  })
  store.camera = {
    getViewport: () => store.getState().viewport,
    setViewport: (vp) => {
      store.setState({ viewport: vp })
      store.getState().onMove?.(null, vp)
    },
    fitView: vi.fn(),
  }
  const api = createInstance(store)
  let now = 1000
  const callbacks: FrameRequestCallback[] = []
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    callbacks.push(fn)
    return callbacks.length
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  try {
    const startVp = { x: 0, y: 0, zoom: 1.5 }
    const targetVp = { x: -2400, y: -1200, zoom: 2 }
    const smoothSamples: { x: number; y: number; zoom: number }[] = []
    const smoothDone = api.setViewport(targetVp, { duration: 400 })
    for (const frac of [0.25, 0.5, 0.75, 1]) {
      now = 1000 + 400 * frac
      callbacks.at(-1)!(now)
      smoothSamples.push(api.getViewport())
    }
    expect(await smoothDone).toBe(true)
    // Mid-flight during a long pan, D3 zoom interpolation zooms OUT below both endpoints
    expect(smoothSamples[1].zoom).toBeLessThan(
      Math.min(startVp.zoom, targetVp.zoom),
    )
    // Verify exact van Wijk & Nuij / d3-interpolateZoom midpoint (t = 0.5, easeCubicInOut(0.5) = 0.5)
    const cx = 400
    const cy = 300
    const extentSize = 800
    const ux0 = (cx - startVp.x) / startVp.zoom
    const uy0 = (cy - startVp.y) / startVp.zoom
    const w0 = extentSize / startVp.zoom
    const ux1 = (cx - targetVp.x) / targetVp.zoom
    const uy1 = (cy - targetVp.y) / targetVp.zoom
    const w1 = extentSize / targetVp.zoom
    const dx = ux1 - ux0
    const dy = uy1 - uy0
    const d2 = dx * dx + dy * dy
    const d1 = Math.sqrt(d2)
    const b0 = (w1 * w1 - w0 * w0 + 4 * d2) / (4 * w0 * d1)
    const b1 = (w1 * w1 - w0 * w0 - 4 * d2) / (4 * w1 * d1)
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0)
    const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1)
    const midS = (0.5 * (r1 - r0)) / Math.SQRT2
    const midU =
      (w0 / (2 * d1)) *
      (Math.cosh(r0) * Math.tanh(Math.SQRT2 * midS + r0) - Math.sinh(r0))
    const midW = (w0 * Math.cosh(r0)) / Math.cosh(Math.SQRT2 * midS + r0)
    const midZoom = extentSize / midW
    expect(smoothSamples[1].zoom).toBeCloseTo(midZoom, 6)
    expect(smoothSamples[1].x).toBeCloseTo(
      cx - (ux0 + (midU * dx) / d1) * midZoom,
      6,
    )
    expect(smoothSamples[1].y).toBeCloseTo(
      cy - (uy0 + (midU * dy) / d1) * midZoom,
      6,
    )
    expect(smoothSamples[3]).toEqual(targetVp)
    expect(events[0]).toEqual({ phase: 'start', event: null, vp: startVp })
    expect(events.at(-1)).toEqual({ phase: 'end', event: null, vp: targetVp })
    expect(events.every((e) => e.event === null)).toBe(true)

    // Explicit linear interpolation blends x, y, zoom linearly
    await api.setViewport(startVp)
    const linearSamples: { x: number; y: number; zoom: number }[] = []
    now = 2000
    const linearDone = api.setViewport(targetVp, {
      duration: 400,
      interpolate: 'linear',
      ease: (t) => t,
    })
    for (const frac of [0.25, 0.5, 0.75, 1]) {
      now = 2000 + 400 * frac
      callbacks.at(-1)!(now)
      linearSamples.push(api.getViewport())
    }
    expect(await linearDone).toBe(true)
    expect(linearSamples[0]).toEqual({ x: -600, y: -300, zoom: 1.625 })
    expect(linearSamples[1]).toEqual({ x: -1200, y: -600, zoom: 1.75 })
    expect(linearSamples[2]).toEqual({ x: -1800, y: -900, zoom: 1.875 })
    expect(linearSamples[3]).toEqual(targetVp)

    // Animated fitView and fitBounds also use smooth D3 zoom interpolation
    await api.setViewport(startVp)
    now = 3000
    const fitDone = api.fitView({ duration: 400 })
    now = 3200
    callbacks.at(-1)!(now)
    const fitMid = api.getViewport()
    now = 3400
    callbacks.at(-1)!(now)
    expect(await fitDone).toBe(true)
    const fitEnd = api.getViewport()
    expect(fitMid.zoom).toBeLessThan(Math.min(startVp.zoom, fitEnd.zoom))
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
