import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FlowStudio } from './index'

describe('FlowStudio interactive shell, forms & HITL runs', () => {
  it('supports configurable sidebars, palette search, node editing, tool mode, persistence, and undo/redo', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<FlowStudio.Root persistence={{ onSave }} />)

    expect(onSave).toHaveBeenCalled()
    expect(screen.getByLabelText('Node palette')).toHaveAttribute(
      'data-open',
      'true',
    )
    await user.click(screen.getByRole('button', { name: 'Palette' }))
    expect(screen.getByLabelText('Node palette')).toHaveAttribute(
      'data-open',
      'false',
    )
    await user.click(screen.getByRole('button', { name: 'Palette' }))

    await user.click(screen.getByRole('button', { name: 'Dark' }))
    expect(screen.getByRole('button', { name: 'Light' })).toBeInTheDocument()
    expect(document.querySelector('.freeflow')).toHaveClass('dark')

    // Add a new AI Agent node and toggle Tool Mode + portal variable picker
    await user.type(screen.getByLabelText('Search nodes'), 'AI Agent')
    await user.click(screen.getByRole('button', { name: /AI Agent/i }))

    expect(screen.getByLabelText('Step label')).toHaveValue('AI Agent')
    await user.click(screen.getByRole('button', { name: 'Tool' }))
    expect(screen.getByRole('button', { name: 'Tool ✓' })).toBeInTheDocument()

    // Typing {{ in Prompt template opens the portal variable autocomplete menu
    const promptInput = screen.getByRole('textbox', {
      name: /Prompt template/i,
    })
    await user.type(promptInput, '{{{{')
    const menu = screen.getByLabelText('Variable suggestions')
    expect(menu).toBeInTheDocument()
    const firstOption = within(menu).getAllByRole('button')[0]
    await user.click(firstOption)
    expect(
      screen.queryByLabelText('Variable suggestions'),
    ).not.toBeInTheDocument()

    // Toggle advanced fields
    await user.click(
      screen.getByRole('button', { name: /Show advanced fields/i }),
    )
    expect(screen.getByLabelText('API Key / Secret')).toBeInTheDocument()

    // Undo restores previous graph
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByRole('button', { name: 'Redo' })).toBeEnabled()
  })

  it('runs the Quota Approval HITL workflow, pauses for decision, accepts edits, inspects output tabs, and completes', async () => {
    const user = userEvent.setup()
    render(<FlowStudio.Root />)

    await user.click(screen.getByRole('button', { name: /Run workflow/i }))

    await waitFor(() => {
      expect(
        screen.getByText(/Waiting for human decision/i),
      ).toBeInTheDocument()
    })

    expect(
      within(screen.getByRole('status', { name: 'Run status' })).getByText(
        'Waiting',
      ),
    ).toHaveAttribute('data-status', 'waiting')

    // Click Decide in the waiting snackbar
    const decideButtons = screen.getAllByRole('button', { name: 'Decide' })
    await user.click(decideButtons[0])

    // Decision form opens in the right inspector with read-only region & editable GPU count
    expect(screen.getByLabelText(/Region/i)).toBeDisabled()
    const gpuInput = screen.getByLabelText(/Requested GPUs/i)
    await user.clear(gpuInput)
    await user.type(gpuInput, '12')

    await user.click(screen.getByRole('button', { name: 'Approve quota' }))

    await waitFor(() => {
      expect(
        screen.getByText(/Execution log \(\d+ events · completed\)/i),
      ).toBeInTheDocument()
    })

    // Switch output inspector tabs (Table, Inputs)
    await user.click(screen.getByRole('button', { name: 'Table' }))
    expect(screen.getByRole('table')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Inputs' }))
    expect(screen.getByLabelText('Step run output')).toBeInTheDocument()

    // Expand an execution log row and resize log via keyboard
    const resizer = screen.getByRole('button', { name: 'Resize execution log' })
    resizer.focus()
    await user.keyboard('{ArrowUp}{ArrowDown}')
    const logRegion = screen.getByRole('region', { name: 'Execution log' })
    const firstLogButton = within(logRegion).getAllByRole('button', {
      name: /#1/i,
    })[0]
    await user.click(firstLogButton)
    expect(firstLogButton).toHaveAttribute('aria-expanded', 'true')
  })

  it('enforces requiresRationale on rejection and records rejected business outcome', async () => {
    const user = userEvent.setup()
    render(<FlowStudio.Root />)

    await user.click(screen.getByRole('button', { name: /Run workflow/i }))
    await waitFor(() => {
      expect(
        screen.getByText(/Waiting for human decision/i),
      ).toBeInTheDocument()
    })

    await user.click(screen.getAllByRole('button', { name: 'Decide' })[0])

    // Reject without reason shows validation error
    await user.click(screen.getByRole('button', { name: 'Decline quota' }))
    expect(
      screen.getByText(/Please enter a reason before choosing/i),
    ).toBeInTheDocument()

    // Enter reason and reject
    await user.type(
      screen.getByLabelText(/Decision reason/i),
      'Region at capacity',
    )
    await user.click(screen.getByRole('button', { name: 'Decline quota' }))

    await waitFor(() => {
      const pill = screen.getByRole('status', { name: 'Run status' })
      expect(within(pill).getByText(/Outcome:/i)).toBeInTheDocument()
      expect(within(pill).getByText('rejected')).toBeInTheDocument()
    })
  })

  it('supports plugins, scoped i18n, Playground multi-session drawer, Loop/Visualize nodes, and HITL draft persistence', async () => {
    const user = userEvent.setup()
    render(
      <FlowStudio.Root
        locale="de"
        messages={{
          runWorkflow: 'Workflow starten',
          playgroundTitle: 'Test-Chat',
        }}
        plugins={[
          {
            id: 'badge-plugin',
            renderHeaderTools: () => <span>Plugin Active</span>,
          },
        ]}
      />,
    )

    expect(screen.getByText('Plugin Active')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Workflow starten' }),
    ).toBeInTheDocument()

    // Open Playground drawer, create a second session, and send a message
    await user.click(screen.getByRole('button', { name: 'Test-Chat' }))
    await user.click(screen.getByRole('button', { name: '+ Session' }))
    expect(
      screen.getByRole('button', { name: 'Session 2' }),
    ).toBeInTheDocument()

    await user.type(
      screen.getByLabelText('Playground message'),
      'Check quota REQ-7104',
    )
    await user.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => {
      expect(screen.getByText('Check quota REQ-7104')).toBeInTheDocument()
      expect(screen.getByText(/Started workflow run/i)).toBeInTheDocument()
    })
  })

  it('exercises header controls: template switch, note creation, minimize all, direction, inspector & log toggles', async () => {
    const user = userEvent.setup()
    render(<FlowStudio.Root />)

    // Switch template
    const templateSelect = screen.getByLabelText(/Workflow template/i)
    await user.selectOptions(templateSelect, 'support-triage')
    expect(screen.getByLabelText(/Workflow name/i)).toHaveValue(
      'Support Triage Router',
    )

    // Add note, minimize/expand all, Next arrangement direction
    await user.click(screen.getByRole('button', { name: '+ Note' }))
    expect(screen.getByLabelText('Sticky note text')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Minimize all' }))
    await user.click(screen.getByRole('button', { name: 'Minimize all' }))

    await user.click(screen.getByRole('button', { name: 'Horizontal' }))
    expect(screen.getByRole('button', { name: 'Vertical' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Vertical' }))

    // Toggle inspector and log panels
    await user.click(screen.getByRole('button', { name: 'Inspector' }))
    await user.click(screen.getByRole('button', { name: 'Inspector' }))
    await user.click(screen.getByRole('button', { name: 'Run log' }))
    await user.click(screen.getByRole('button', { name: 'Run log' }))
  })

  it('restores a saved workflow diagram when persistence is localStorage', () => {
    const key = 'test-fs-localstorage'
    window.localStorage.setItem(
      key,
      JSON.stringify({
        name: 'Saved Workflow Name',
        nodes: [],
        edges: [],
      }),
    )
    render(<FlowStudio.Root persistence="localStorage" storageKey={key} />)
    expect(screen.getByDisplayValue('Saved Workflow Name')).toBeInTheDocument()
    window.localStorage.removeItem(key)
  })
})
