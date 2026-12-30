import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import react from '@vitejs/plugin-react'
import { createServer } from 'vite'

const workspace = resolve(import.meta.dirname, '..')

const fixtureSource = `
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ConnectionLineType,
  NodeResizeControl,
  Position,
  Freeflow,
  getBezierPath,
  getSimpleBezierPath,
  getSmoothStepPath,
  getStraightPath,
} from 'freeflow';
import ${JSON.stringify(join(workspace, 'src/freeflow/canvas/Canvas.css'))};

const h = React.createElement;

function ResizableChild() {
  return h(
    React.Fragment,
    null,
    h(NodeResizeControl, {
      position: 'bottom-right',
      'aria-label': 'Resize bottom-right',
    }),
    h(NodeResizeControl, {
      position: 'top-left',
      'aria-label': 'Resize top-left',
    }),
    h('span', null, 'Child'),
  );
}

const nodeTypes = { resizable: ResizableChild };

function initialNodes(expandParent) {
  return [
    {
      id: 'parent',
      type: 'group',
      position: { x: 100, y: 100 },
      width: 200,
      height: 150,
      data: { label: 'Parent' },
    },
    {
      id: 'child',
      type: 'resizable',
      parentId: 'parent',
      expandParent,
      position: { x: 20, y: 50 },
      width: 100,
      height: 40,
      sourcePosition: Position.Right,
      data: { label: 'Child' },
    },
    {
      id: 'sibling',
      parentId: 'parent',
      position: { x: 130, y: 100 },
      width: 60,
      height: 30,
      data: { label: 'Sibling' },
    },
    {
      id: 'far',
      position: { x: 1800, y: 900 },
      width: 160,
      height: 80,
      data: { label: 'Far' },
    },
  ];
}

function App() {
  const [expandParent, setExpandParent] = useState(true);
  const [nodes, setNodes] = useState(() => initialNodes(true));
  const [lineType, setLineType] = useState(ConnectionLineType.SmoothStep);
  const apiRef = useRef(null);
  const movesRef = useRef([]);

  const recordMove = (phase) => (event, viewport) => {
    movesRef.current.push({
      phase,
      isNull: event === null,
      isMouseEvent: event instanceof MouseEvent,
      isWheelEvent: event instanceof WheelEvent,
      eventType: event ? event.type : null,
      viewport,
    });
  };

  useEffect(() => {
    window.__interactions = {
      reset(flag) {
        setExpandParent(flag);
        setNodes(initialNodes(flag));
        movesRef.current = [];
        return apiRef.current?.setViewport({ x: 0, y: 0, zoom: 1 });
      },
      setLineType(next) {
        setLineType(next);
      },
      getNodes() {
        return nodes;
      },
      getMoves() {
        return movesRef.current;
      },
      clearMoves() {
        movesRef.current = [];
      },
      getViewport() {
        return apiRef.current?.getViewport();
      },
      setViewport(vp, options) {
        return apiRef.current?.setViewport(vp, options);
      },
      fitBounds(rect, options) {
        return apiRef.current?.fitBounds(rect, options);
      },
      fitView(options) {
        return apiRef.current?.fitView(options);
      },
      paths: {
        getBezierPath,
        getSimpleBezierPath,
        getSmoothStepPath,
        getStraightPath,
      },
    };
  }, [nodes, expandParent, lineType]);

  return h(
    'main',
    { style: { width: 800, height: 600 } },
    h(Freeflow, {
      nodes,
      edges: [],
      nodeTypes,
      defaultViewport: { x: 0, y: 0, zoom: 1 },
      minZoom: 0.1,
      maxZoom: 4,
      nodeDragThreshold: 0,
      connectionLineType: lineType,
      onInit: (api) => {
        apiRef.current = api;
      },
      onNodesChange: (changes) => {
        setNodes((current) => changes.applyTo(current));
      },
      onMoveStart: recordMove('start'),
      onMove: recordMove('move'),
      onMoveEnd: recordMove('end'),
    }),
  );
}

createRoot(document.getElementById('root')).render(h(App));
`

type InteractionApi = {
  reset: (flag: boolean) => Promise<boolean>
  setLineType: (next: string) => void
  getNodes: () => {
    id: string
    position: { x: number; y: number }
    width?: number
    height?: number
  }[]
  getMoves: () => {
    phase: 'start' | 'move' | 'end'
    isNull: boolean
    isMouseEvent: boolean
    isWheelEvent: boolean
    eventType: string | null
    viewport: { x: number; y: number; zoom: number }
  }[]
  clearMoves: () => void
  getViewport: () => { x: number; y: number; zoom: number }
  setViewport: (
    vp: { x: number; y: number; zoom: number },
    options?: { duration?: number; interpolate?: 'smooth' | 'linear' },
  ) => Promise<boolean>
  fitBounds: (
    rect: { x: number; y: number; width: number; height: number },
    options?: { duration?: number; interpolate?: 'smooth' | 'linear' },
  ) => Promise<boolean>
  fitView: (options?: {
    duration?: number
    interpolate?: 'smooth' | 'linear'
  }) => Promise<boolean>
}

declare global {
  interface Window {
    __interactions?: InteractionApi
  }
}

async function dragFrom(page: Page, locator: Locator, dx: number, dy: number) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Target element is not visible')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 6 })
  await page.mouse.up()
}

async function withFixtureServer(run: (origin: string) => Promise<void>) {
  const fixtureRoot = await mkdtemp(join(tmpdir(), 'freeflow-interactions-'))
  await mkdir(join(fixtureRoot, 'src'), { recursive: true })
  await writeFile(
    join(fixtureRoot, 'index.html'),
    '<style>html,body,#root{margin:0;width:100%;height:100%}*,*:before,*:after{box-sizing:border-box}</style><div id="root"></div><script type="module" src="/src/main.jsx"></script>',
  )
  await writeFile(join(fixtureRoot, 'src', 'main.jsx'), fixtureSource)
  const server = await createServer({
    root: fixtureRoot,
    configFile: false,
    logLevel: 'error',
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 0,
      fs: { allow: [fixtureRoot, workspace] },
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        'react/jsx-runtime': join(
          workspace,
          'node_modules/react/jsx-runtime.js',
        ),
        'react/jsx-dev-runtime': join(
          workspace,
          'node_modules/react/jsx-dev-runtime.js',
        ),
        'react-dom/client': join(workspace, 'node_modules/react-dom/client.js'),
        'react-dom': join(workspace, 'node_modules/react-dom'),
        react: join(workspace, 'node_modules/react'),
        freeflow: join(workspace, 'src/freeflow/index.ts'),
      },
    },
  })
  try {
    await server.listen()
    const address = server.httpServer?.address()
    if (!address || typeof address === 'string')
      throw new Error('Vite did not expose a TCP address')
    await run(`http://127.0.0.1:${address.port}`)
  } finally {
    await server.close()
    await rm(fixtureRoot, { recursive: true, force: true })
  }
}

test.describe('library interactions in Chromium', () => {
  test('honors expandParent on drag and resize across all boundaries and preserves bounds when disabled', async ({
    page,
  }) => {
    await withFixtureServer(async (origin) => {
      await page.setViewportSize({ width: 800, height: 600 })
      await page.goto(origin, { waitUntil: 'networkidle' })
      await page.waitForFunction(() => Boolean(window.__interactions))

      // 1. Drag across right/bottom, then left/top with expandParent=true
      await page.evaluate(() => window.__interactions!.reset(true))
      const child = page.locator('[data-canvas-node="child"] .flow-node__body')
      await dragFrom(page, child, 120, 90)
      let nodes = await page.evaluate(() => window.__interactions!.getNodes())
      expect(nodes.find((n) => n.id === 'parent')).toMatchObject({
        position: { x: 100, y: 100 },
        width: 240,
        height: 180,
      })
      expect(nodes.find((n) => n.id === 'sibling')?.position).toEqual({
        x: 130,
        y: 100,
      })

      await dragFrom(page, child, -170, -160)
      nodes = await page.evaluate(() => window.__interactions!.getNodes())
      expect(nodes.find((n) => n.id === 'parent')).toMatchObject({
        position: { x: 70, y: 80 },
        width: 270,
        height: 200,
      })
      expect(nodes.find((n) => n.id === 'child')?.position).toEqual({
        x: 0,
        y: 0,
      })
      expect(nodes.find((n) => n.id === 'sibling')?.position).toEqual({
        x: 160,
        y: 120,
      })

      // 2. Resize across right/bottom, then left/top with expandParent=true
      await page.evaluate(() => window.__interactions!.reset(true))
      await dragFrom(
        page,
        page.getByRole('button', { name: 'Resize bottom-right' }),
        120,
        90,
      )
      nodes = await page.evaluate(() => window.__interactions!.getNodes())
      expect(nodes.find((n) => n.id === 'parent')).toMatchObject({
        position: { x: 100, y: 100 },
        width: 240,
        height: 180,
      })
      expect(nodes.find((n) => n.id === 'sibling')?.position).toEqual({
        x: 130,
        y: 100,
      })

      await dragFrom(
        page,
        page.getByRole('button', { name: 'Resize top-left' }),
        -50,
        -70,
      )
      nodes = await page.evaluate(() => window.__interactions!.getNodes())
      expect(nodes.find((n) => n.id === 'parent')).toMatchObject({
        position: { x: 70, y: 80 },
        width: 270,
        height: 200,
      })
      expect(nodes.find((n) => n.id === 'sibling')?.position).toEqual({
        x: 160,
        y: 120,
      })

      // 3. Disabled expandParent leaves parent bounds and sibling positions unchanged
      await page.evaluate(() => window.__interactions!.reset(false))
      await dragFrom(page, child, 140, 100)
      nodes = await page.evaluate(() => window.__interactions!.getNodes())
      expect(nodes.find((n) => n.id === 'parent')).toMatchObject({
        position: { x: 100, y: 100 },
        width: 200,
        height: 150,
      })
      expect(nodes.find((n) => n.id === 'sibling')?.position).toEqual({
        x: 130,
        y: 100,
      })
    })
  })

  test('renders distinct SVG preview paths before pointer release for step, smoothstep, and simplebezier', async ({
    page,
  }) => {
    await withFixtureServer(async (origin) => {
      await page.setViewportSize({ width: 800, height: 600 })
      await page.goto(origin, { waitUntil: 'networkidle' })
      await page.waitForFunction(() => Boolean(window.__interactions))
      await page.evaluate(() => window.__interactions!.reset(true))

      const source = page.getByRole('button', { name: 'Connect from Child' })
      const box = await source.boundingBox()
      if (!box) throw new Error('Source handle is not visible')
      const startX = box.x + box.width / 2
      const startY = box.y + box.height / 2

      const capturePreview = async (
        type: string,
        targetX: number,
        targetY: number,
      ) => {
        await page.evaluate(
          (next) => window.__interactions!.setLineType(next),
          type,
        )
        await page.mouse.move(startX, startY)
        await page.mouse.down()
        await page.mouse.move(targetX, targetY, { steps: 4 })
        const d = await page
          .locator('.freeflow__connection-path')
          .getAttribute('d')
        await page.mouse.up()
        return d
      }

      // Same handle positions for step, smoothstep, and simplebezier forward drag
      const stepPath = await capturePreview('step', startX + 140, startY + 100)
      const smoothStepPath = await capturePreview(
        'smoothstep',
        startX + 140,
        startY + 100,
      )
      const simpleBezierForward = await capturePreview(
        'simplebezier',
        startX + 140,
        startY + 100,
      )

      expect(stepPath).toBeTruthy()
      expect(smoothStepPath).toBeTruthy()
      expect(simpleBezierForward).toBeTruthy()
      expect(smoothStepPath).not.toBe(stepPath)
      // SmoothStep has non-zero radius quadratic curves (distinct from Step's zero-radius corners)
      expect(smoothStepPath).toContain('Q ')
      expect(simpleBezierForward).toContain('C')

      // Backward drag distinguishes simplebezier from default bezier
      const simpleBezierBack = await capturePreview(
        'simplebezier',
        startX - 100,
        startY + 100,
      )
      const bezierBack = await capturePreview(
        'default',
        startX - 100,
        startY + 100,
      )
      expect(simpleBezierBack).toContain('C')
      expect(bezierBack).toContain('C')
      expect(simpleBezierBack).not.toBe(bezierBack)
    })
  })

  test('forwards originating events to viewport callbacks and matches smooth vs linear camera trajectories', async ({
    page,
  }) => {
    await withFixtureServer(async (origin) => {
      await page.setViewportSize({ width: 800, height: 600 })
      await page.goto(origin, { waitUntil: 'networkidle' })
      await page.waitForFunction(() => Boolean(window.__interactions))
      await page.evaluate(() => window.__interactions!.reset(true))

      // 1. Pointer pan
      await page.evaluate(() => window.__interactions!.clearMoves())
      await page.mouse.move(500, 400)
      await page.mouse.down()
      await page.mouse.move(560, 440, { steps: 4 })
      await page.mouse.up()
      const panMoves = await page.evaluate(() =>
        window.__interactions!.getMoves(),
      )
      expect(panMoves[0].phase).toBe('start')
      expect(panMoves[0].isMouseEvent).toBe(true)
      expect(panMoves.at(-1)?.phase).toBe('end')
      expect(panMoves.at(-1)?.isMouseEvent).toBe(true)
      expect(panMoves.some((m) => m.phase === 'move' && m.isMouseEvent)).toBe(
        true,
      )

      // 2. Wheel zoom
      await page.evaluate(() => window.__interactions!.clearMoves())
      await page.mouse.move(400, 300)
      await page.mouse.wheel(0, -120)
      await expect
        .poll(() =>
          page.evaluate(() => window.__interactions!.getMoves().length),
        )
        .toBeGreaterThanOrEqual(3)
      const wheelMoves = await page.evaluate(() =>
        window.__interactions!.getMoves(),
      )
      expect(wheelMoves.map((m) => m.phase)).toEqual(['start', 'move', 'end'])
      expect(wheelMoves.every((m) => m.isWheelEvent && m.isMouseEvent)).toBe(
        true,
      )

      // 3. Programmatic viewport change
      await page.evaluate(() => window.__interactions!.clearMoves())
      await page.evaluate(() =>
        window.__interactions!.setViewport({ x: 0, y: 0, zoom: 1.5 }),
      )
      const progMoves = await page.evaluate(() =>
        window.__interactions!.getMoves(),
      )
      expect(progMoves.map((m) => m.phase)).toEqual(['start', 'move', 'end'])
      expect(progMoves.every((m) => m.isNull)).toBe(true)

      // 4. Smooth D3 zoom trajectory vs explicit linear interpolation during a long pan + zoom change
      const target = { x: -2400, y: -1200, zoom: 2 }
      await page.evaluate(() => window.__interactions!.clearMoves())
      await page.evaluate(
        (vp) => window.__interactions!.setViewport(vp, { duration: 300 }),
        target,
      )
      const smoothFrames = await page.evaluate(() =>
        window.__interactions!.getMoves().filter((m) => m.phase === 'move'),
      )
      expect(smoothFrames.length).toBeGreaterThan(2)
      const smoothMinZoom = Math.min(
        ...smoothFrames.map((f) => f.viewport.zoom),
      )
      // D3 zoom interpolation dips zoom below both start (1.5) and target (2) during a long pan
      expect(smoothMinZoom).toBeLessThan(1.5)
      expect(
        await page.evaluate(() => window.__interactions!.getViewport()),
      ).toEqual(target)

      await page.evaluate(() =>
        window.__interactions!.setViewport({ x: 0, y: 0, zoom: 1.5 }),
      )
      await page.evaluate(() => window.__interactions!.clearMoves())
      await page.evaluate(
        (vp) =>
          window.__interactions!.setViewport(vp, {
            duration: 300,
            interpolate: 'linear',
          }),
        target,
      )
      const linearFrames = await page.evaluate(() =>
        window.__interactions!.getMoves().filter((m) => m.phase === 'move'),
      )
      expect(linearFrames.length).toBeGreaterThan(2)
      const linearMinZoom = Math.min(
        ...linearFrames.map((f) => f.viewport.zoom),
      )
      // Linear interpolation stays monotonically between 1.5 and 2.0
      expect(linearMinZoom).toBeGreaterThanOrEqual(1.5)
      expect(
        await page.evaluate(() => window.__interactions!.getViewport()),
      ).toEqual(target)
    })
  })
})
