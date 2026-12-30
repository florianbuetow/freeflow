import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { shapePaths } from '../editor/shapes'
import { ShapesDemo } from './ShapesDemo'

it('opens an incident-response map with every shape and updates the minimap', () => {
  const { container } = render(<ShapesDemo />)

  const evidence = screen.getByRole('group', {
    name: 'Evidence cache',
  })
  const minimap = screen.getByRole('img', { name: 'Shape minimap' })
  const initialColor = screen.getByRole('button', {
    name: 'Set shape color #ffd166',
    pressed: true,
  })
  const color = screen.getByRole('button', { name: 'Set shape color #ef476f' })

  fireEvent.click(color)

  expect(initialColor).toHaveAttribute('aria-pressed', 'false')
  expect(color).toHaveAttribute('aria-pressed', 'true')
  expect(evidence.querySelector('path')).toHaveAttribute('fill', '#ef476f')
  expect(
    minimap.querySelector('[data-minimap-shape="evidence"] path'),
  ).toHaveAttribute('fill', '#ef476f')
  expect(minimap.querySelectorAll('svg[data-minimap-shape]')).toHaveLength(12)
  const scenario = {
    'Signal received': 'round-rectangle',
    Triage: 'diamond',
    Runbook: 'document',
    'Evidence cache': 'cylinder',
    'Contain incident': 'arrow-rectangle',
    'Notify owners': 'parallelogram',
    'Verify recovery': 'hexagon',
    'Service metrics': 'rectangle',
    Escalate: 'triangle',
    'Recovery window': 'stadium',
    'Follow-up action': 'plus',
    'Archive record': 'circle',
  } as const
  for (const [label, kind] of Object.entries(scenario)) {
    expect(
      screen.getByRole('group', { name: label }).querySelector('svg > path'),
    ).toHaveAttribute('d', shapePaths[kind].split(/(?<=Z)(?=M)/)[0])
  }
  expect(new Set(Object.values(scenario))).toEqual(
    new Set(Object.keys(shapePaths)),
  )
  expect(container.querySelectorAll('.freeflow__edge')).toHaveLength(14)
})
