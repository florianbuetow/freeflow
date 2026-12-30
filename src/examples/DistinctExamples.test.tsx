import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  ConnectionRuleExample,
  EdgeFeatureExample,
  FloatingEdgeExample,
} from './DistinctExamples'
import { exampleCatalog } from './inventory'
import { exampleDownloads } from '../export/downloadCatalog'

async function connect(source: string, target: string) {
  const user = userEvent.setup()
  await user.click(
    screen.getByRole('button', { name: `Connect from ${source}` }),
  )
  await user.click(screen.getByRole('button', { name: `Connect to ${target}` }))
}

describe('dedicated connection rules', () => {
  it('uses a distinct route and downloadable project for every split example', () => {
    const names = [
      'Port Capacity Limit',
      'Acyclic Graph Guard',
      'Target Compatibility Rules',
      'Custom Link Renderers',
      'Detach Link on Drop',
      'Interactive Link Badges',
      'Inline Link Actions',
      'Arrowheads & Caps',
      'Perimeter Connectors',
      'Cardinal Connectors',
      'Drop Node onto Link',
    ]
    const examples = names.map((name) =>
      exampleCatalog.find((item) => item.name === name),
    )
    expect(examples.every(Boolean)).toBe(true)
    expect(new Set(examples.map((item) => item?.route)).size).toBe(names.length)
    for (const example of examples)
      expect(exampleDownloads).toContain(example?.demoId)
    expect(new Set(exampleDownloads).size).toBe(exampleDownloads.length)
  })

  it('enforces an outgoing handle limit through real handle actions', async () => {
    render(<ConnectionRuleExample mode="limit" />)
    await connect('A', 'B')
    await connect('A', 'C')
    expect(
      screen.getByRole('button', { name: 'Connect from A' }),
    ).toBeDisabled()
    expect(screen.getByText('Connected A to C.')).toBeInTheDocument()
    expect(document.querySelectorAll('.freeflow__edge')).toHaveLength(2)
  })

  it('rejects a drawn cycle and a target that fails validation', async () => {
    const cycle = render(<ConnectionRuleExample mode="cycles" />)
    await connect('C', 'A')
    expect(screen.getByText('Cycle rejected.')).toBeInTheDocument()
    expect(document.querySelectorAll('.freeflow__edge')).toHaveLength(2)
    cycle.unmount()

    render(<ConnectionRuleExample mode="validation" />)
    await connect('A', 'C')
    expect(
      screen.getByText('Validation rejected this target.'),
    ).toBeInTheDocument()
    await connect('A', 'B')
    expect(screen.getByText('Connected A to B.')).toBeInTheDocument()
    expect(document.querySelectorAll('.freeflow__edge')).toHaveLength(1)
  })
})

describe('dedicated edge examples', () => {
  it('executes custom-edge, HTML-label, toolbar, and marker interactions', async () => {
    const user = userEvent.setup()
    const custom = render(<EdgeFeatureExample mode="custom" />)
    await user.click(screen.getByRole('button', { name: 'Remove edge' }))
    expect(document.querySelectorAll('.freeflow__edge')).toHaveLength(0)
    custom.unmount()

    const labels = render(<EdgeFeatureExample mode="labels" />)
    await user.click(
      screen.getByRole('button', { name: 'Interactive HTML label' }),
    )
    expect(
      screen.getByRole('button', { name: 'Label clicked' }),
    ).toBeInTheDocument()
    labels.unmount()

    const toolbar = render(<EdgeFeatureExample mode="toolbar" />)
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    expect(screen.getByRole('button', { name: 'Approved' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(document.querySelectorAll('.freeflow__edge')).toHaveLength(0)
    toolbar.unmount()

    render(<EdgeFeatureExample mode="markers" />)
    expect(document.querySelectorAll('.freeflow__edge')).toHaveLength(2)
    expect(document.querySelectorAll('marker').length).toBeGreaterThanOrEqual(3)
    expect(
      document.querySelectorAll('[marker-end]').length,
    ).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('closed arrow')).toBeInTheDocument()
    expect(screen.getByText('open arrow')).toBeInTheDocument()
  })

  it('deletes a reconnectable edge when its endpoint is dropped on the pane', async () => {
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: () => null,
    })
    const { container } = render(<EdgeFeatureExample mode="delete" />)
    fireEvent.click(container.querySelector('.freeflow__edge-interaction')!)
    const updater = container.querySelector<SVGCircleElement>(
      '.freeflow__edge-updater-target',
    )
    if (!updater) throw new Error('Expected selected-edge reconnect control')
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(updater, {
      pointerId: 31,
      clientX: 250,
      clientY: 100,
    })
    fireEvent.pointerMove(surface, {
      pointerId: 31,
      clientX: 600,
      clientY: 350,
    })
    fireEvent.pointerUp(surface, { pointerId: 31, clientX: 600, clientY: 350 })
    await waitFor(() =>
      expect(
        screen.getByText('Edge deleted after drop on pane.'),
      ).toBeInTheDocument(),
    )
    expect(document.querySelectorAll('.freeflow__edge')).toHaveLength(0)
    Reflect.deleteProperty(document, 'elementFromPoint')
  })
})

function setBounds(element: Element) {
  Object.defineProperty(element, 'getScreenCTM', {
    configurable: true,
    value: () => ({ inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) }),
  })
}

describe('dedicated floating edge examples', () => {
  it('uses continuous boundary positions for floating edges and fixed sides for simple edges', () => {
    const floating = render(<FloatingEdgeExample mode="floating" />)
    const flexible = screen.getByLabelText('floating edge canvas')
    setBounds(flexible)
    const before = flexible.querySelector('path')?.getAttribute('d')
    const target = screen.getByText('Target').closest('g')!
    fireEvent.pointerDown(target, { pointerId: 1, clientX: 740, clientY: 235 })
    fireEvent.pointerMove(flexible, {
      pointerId: 1,
      clientX: 500,
      clientY: 370,
    })
    fireEvent.pointerUp(flexible, { pointerId: 1 })
    expect(flexible.querySelector('path')?.getAttribute('d')).not.toBe(before)
    floating.unmount()

    render(<FloatingEdgeExample mode="simple" />)
    expect(
      screen.getByText('Endpoints use the closest fixed sides.'),
    ).toBeInTheDocument()
  })

  it('splits the edge only after the detector is dropped on it', () => {
    render(<FloatingEdgeExample mode="intersection" />)
    const svg = screen.getByLabelText('intersection edge canvas')
    setBounds(svg)
    const detector = screen.getByText('Drop me on the edge').closest('g')!
    fireEvent.pointerDown(detector, { pointerId: 2, clientX: 450, clientY: 95 })
    fireEvent.pointerMove(svg, { pointerId: 2, clientX: 450, clientY: 235 })
    fireEvent.pointerUp(svg, { pointerId: 2, clientX: 450, clientY: 235 })
    expect(screen.getByText('Edge split at dropped node.')).toBeInTheDocument()
    expect(svg.querySelectorAll('path')).toHaveLength(2)
  })
})
