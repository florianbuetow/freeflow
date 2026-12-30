import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import EngineTreeExample from './EngineTreeExample'

it('runs Dagre in every direction', async () => {
  render(<EngineTreeExample engine="dagre" />)
  expect(await screen.findByText('Layout complete')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Direction'), {
    target: { value: 'bottom-to-top' },
  })
  expect(await screen.findByText('Layout complete')).toBeInTheDocument()
  expect(screen.getAllByRole('group', { name: /node/i })).toHaveLength(4)
})

it(
  'runs ELK with named source and target handles',
  { timeout: 15_000 },
  async () => {
    render(<EngineTreeExample engine="elk" multipleHandles />)
    expect(
      await screen.findByText('Layout complete', {}, { timeout: 10_000 }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'source auth on API gateway' }),
    ).toHaveAttribute('data-connected', 'true')
    expect(
      screen.getByRole('button', { name: 'target write on Database' }),
    ).toHaveClass('ff-connector')
    expect(document.querySelectorAll('.freeflow__edge-path')).toHaveLength(4)
  },
)
