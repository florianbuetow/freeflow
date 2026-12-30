import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Landing from './Landing'
import { homeSelection } from '../routing/pageSelection'

describe('Landing', () => {
  it('maximises a workflow template when clicking its card title or maximise button and closes on dismiss', async () => {
    const user = userEvent.setup()
    render(<Landing initial={homeSelection} />)

    const results = screen.getByRole('region', { name: 'Feature results' })
    const workflowCard = results.querySelector<HTMLElement>(
      'article[data-feature="workflow"]',
    )
    expect(workflowCard).not.toBeNull()
    expect(workflowCard).toHaveClass('land-feature-card')
    expect(workflowCard?.querySelector('.land-card-canvas')).not.toBeNull()

    await user.click(
      within(workflowCard!).getByRole('button', { name: 'Workflow' }),
    )

    const dialog = screen.getByRole('dialog', { name: 'Workflow full view' })
    expect(dialog).toBeInTheDocument()
    const frame = within(dialog).getByRole('region', { name: 'Workflow' })
    expect(frame).toHaveClass('ff-demo-frame')
    expect(frame.querySelector('.ff-demo-frame__bar')).not.toBeNull()
    expect(frame.querySelector('.ff-demo-frame__heading')).not.toBeNull()
    expect(within(frame).getByText('Workflow templates')).toBeInTheDocument()
    expect(
      within(frame).getByText('Choose a path by matching text in a branch.'),
    ).toBeInTheDocument()
    expect(
      await within(dialog).findByRole('button', { name: 'Run workflow' }),
    ).toBeInTheDocument()

    await user.click(
      within(dialog).getByRole('button', { name: 'Close Workflow' }),
    )
    expect(
      screen.queryByRole('dialog', { name: 'Workflow full view' }),
    ).not.toBeInTheDocument()

    const aiCard = results.querySelector<HTMLElement>(
      'article[data-feature="ai"]',
    )
    expect(aiCard).not.toBeNull()

    await user.click(
      within(aiCard!).getByRole('button', { name: 'Maximise AI workflow' }),
    )

    const aiDialog = screen.getByRole('dialog', {
      name: 'AI workflow full view',
    })
    expect(aiDialog).toBeInTheDocument()
    expect(
      await within(aiDialog).findByRole('button', { name: 'Run workflow' }),
    ).toBeInTheDocument()
  })

  it('renders the full-width Flow Studio above the feature directory and links Maximise to the full-page route', () => {
    render(<Landing initial={homeSelection} />)

    const studioHeading = screen.getByRole('heading', { name: 'Flow Studio' })
    const dirHeading = screen.getByRole('heading', {
      name: 'Feature directory',
    })
    expect(
      studioHeading.compareDocumentPosition(dirHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    const maximiseLink = screen.getByRole('link', {
      name: 'Maximise Flow Studio',
    })
    expect(maximiseLink).toHaveAttribute('href', '/flow-studio')
  })
})
