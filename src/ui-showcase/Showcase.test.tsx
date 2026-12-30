import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Showcase from './Showcase'

describe('UI component showcase', () => {
  it('opens devtools and places a node using the canvas controls', async () => {
    const user = userEvent.setup()
    render(<Showcase />)

    await user.click(screen.getByRole('button', { name: 'Show devtools' }))
    expect(screen.getByRole('button', { name: 'Nodes' })).toBeInTheDocument()
    expect(screen.getByText('Edges')).toBeInTheDocument()

    const zoomSelect = screen.getByRole('combobox', { name: 'Zoom level' })
    await user.selectOptions(zoomSelect, '1.5')
    expect(zoomSelect).toHaveValue('1.5')

    await user.click(screen.getByText('Playground tools'))
    await user.selectOptions(screen.getByLabelText('Node type'), 'simple')
    await user.click(screen.getByRole('button', { name: 'Add at center' }))
    expect(screen.getByText('Added Simple node.')).toBeInTheDocument()
  })

  it('runs full-node actions, edits annotations, and uses the action menu', async () => {
    const user = userEvent.setup()
    const { container } = render(<Showcase />)
    const graph = within(
      screen.getByRole('region', {
        name: 'Component catalog graph demo',
      }),
    )

    await user.click(graph.getByRole('button', { name: 'Run action' }))
    expect(graph.getByText('Action completed')).toBeInTheDocument()

    const annotation = graph.getByRole('textbox', {
      name: 'Annotation text',
    })
    await user.clear(annotation)
    await user.type(annotation, 'Keep the critical path visible.')
    expect(annotation).toHaveValue('Keep the critical path visible.')

    await user.click(graph.getByRole('button', { name: 'Node actions' }))
    await user.click(graph.getByRole('menuitem', { name: 'Mark ready' }))
    expect(graph.getByText('Marked ready for review.')).toBeInTheDocument()

    await user.click(graph.getByRole('button', { name: 'Node actions' }))
    await user.click(graph.getByRole('menuitem', { name: 'Duplicate node' }))
    expect(
      container.querySelectorAll('.freeflow__node[data-id^="actions"]'),
    ).toHaveLength(2)
  })

  it('opens directly onto the canvas and keeps component demos inside it', async () => {
    const user = userEvent.setup()
    render(<Showcase />)
    const canvas = screen.getByRole('region', {
      name: 'Component catalog graph demo',
    })
    expect(Array.from(screen.getByRole('main').children)).toEqual([canvas])
    await user.click(within(canvas).getByText('Playground tools'))
    await user.selectOptions(
      within(canvas).getByLabelText('Try a demo'),
      'component:handles',
    )
    expect(
      await within(canvas).findByLabelText('source handle Base port'),
    ).toBeInTheDocument()
  })
})
