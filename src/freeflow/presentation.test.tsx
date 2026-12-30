import { createRef } from 'react'
import { renderToString } from 'react-dom/server'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import {
  Freeflow,
  FreeflowProvider,
  Controls,
  Background,
  MiniMap,
  BezierEdge,
  StepEdge,
  SmoothStepEdge,
  SimpleBezierEdge,
  StraightEdge,
  Panel,
  EdgeLabelRenderer,
  ViewportPortal,
  type Node,
  type FreeflowInstance,
} from './index'
const node: Node = {
  id: 'a',
  position: { x: 10, y: 15 },
  width: 120,
  height: 60,
  data: { label: 'Begin' },
}
it('renders a fitted viewport and node content on the server', () => {
  const html = renderToString(
    <Freeflow nodes={[node]} width={400} height={300} fitView>
      <Background />
      <Controls />
    </Freeflow>,
  )
  expect(html).toContain('translate(60px, 60px) scale(2)')
  expect(html).toContain('Begin')
  expect(html).toContain('freeflow__attribution')
  expect(html).toContain('Freeflow')
  expect(html).not.toContain('https://')
})
it('forwards wrapper attributes and routes accessible selection, motion and deletion callbacks', async () => {
  const root = createRef<HTMLDivElement>(),
    moved = vi.fn(),
    over = vi.fn(),
    onDelete = vi.fn(),
    before = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
  let instance: FreeflowInstance | undefined
  render(
    <Freeflow
      ref={root}
      id="editor"
      defaultNodes={[node]}
      onNodeMouseEnter={over}
      onBeforeDelete={before}
      onDelete={onDelete}
      onMove={moved}
      onInit={(i) => {
        instance = i
      }}
      ariaLabelConfig={{
        'controls.zoomIn.ariaLabel': 'Enlarge',
        'node.a11yDescription.ariaLiveMessage': ({ x, y }) =>
          `Position ${x} ${y}`,
      }}
      attributionOptions={{ hideAttribution: true }}
    >
      <Controls />
      <MiniMap zoomable pannable />
    </Freeflow>,
  )
  expect(root.current?.id).toBe('editor')
  expect(screen.queryByText('Freeflow')).not.toBeInTheDocument()
  const target = screen.getByRole('group', { name: 'Begin' })
  fireEvent.mouseEnter(target)
  expect(over).toHaveBeenCalledOnce()
  fireEvent.keyDown(target, { key: 'Enter' })
  fireEvent.keyDown(target, { key: 'ArrowRight' })
  expect(screen.getByText('Position 15 15')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Enlarge' }))
  expect(moved).toHaveBeenCalled()
  await act(async () => {
    expect(
      (await instance!.deleteElements({ nodes: [node] })).deletedNodes,
    ).toHaveLength(0)
  })
  await act(async () => {
    await instance!.deleteElements({ nodes: [node] })
  })
  expect(onDelete).toHaveBeenCalledOnce()
  expect(screen.queryByText('Begin')).not.toBeInTheDocument()
})
it('renders built-in edges and custom backgrounds with independent identifiers', () => {
  render(
    <Freeflow
      defaultNodes={[node]}
      attributionOptions={{ hideAttribution: true }}
    >
      <Panel position="top-center">
        <svg>
          {[
            BezierEdge,
            StraightEdge,
            SimpleBezierEdge,
            StepEdge,
            SmoothStepEdge,
          ].map((Component, i) => (
            <Component
              key={i}
              sourceX={0}
              sourceY={1}
              targetX={40}
              targetY={60}
              label={'Path ' + i}
            />
          ))}
        </svg>
      </Panel>
      <Background
        id="lines"
        variant="lines"
        gap={[12, 16]}
        offset={3}
        lineWidth={2}
      />
      <Background id="cross" variant="cross" />
      <EdgeLabelRenderer>
        <span>Overlay label</span>
      </EdgeLabelRenderer>
      <ViewportPortal>
        <span>Canvas overlay</span>
      </ViewportPortal>
    </Freeflow>,
  )
  expect(screen.getAllByText(/Path \d/)).toHaveLength(5)
  expect(document.getElementById('lines')).toBeInTheDocument()
  expect(document.getElementById('cross')).toBeInTheDocument()
})
it('culls offscreen nodes without losing them in the provider', () => {
  let instance: FreeflowInstance | undefined
  render(
    <FreeflowProvider>
      <Freeflow
        width={300}
        height={200}
        nodes={[
          node,
          {
            ...node,
            id: 'far',
            data: { label: 'Outside' },
            position: { x: 2500, y: 3000 },
          },
        ]}
        onlyRenderVisibleElements
        onInit={(i) => {
          instance = i
        }}
      />
    </FreeflowProvider>,
  )
  expect(screen.getByText('Begin')).toBeInTheDocument()
  expect(screen.queryByText('Outside')).not.toBeInTheDocument()
  expect(instance?.getNodes()).toHaveLength(2)
})
