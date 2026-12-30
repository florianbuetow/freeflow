import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FreeflowProvider, type Node } from '../freeflow/index'
import {
  ButtonHandle,
  EdgeWithButton,
  LabeledHandle,
  NodeSearch,
  PlaceholderNode,
} from './index'

const nodes: Node[] = [
  {
    id: 'account',
    position: { x: 40, y: 60 },
    data: { label: 'Customer account' },
    width: 140,
    height: 52,
  },
]

describe('Freeflow UI components', () => {
  it('filters nodes and returns the selected node', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(
      <FreeflowProvider initialNodes={nodes}>
        <NodeSearch onSelect={onSelect} />
      </FreeflowProvider>,
    )

    await user.type(screen.getByLabelText('Search nodes'), 'account')
    await user.click(screen.getByRole('button', { name: 'Customer account' }))

    expect(onSelect).toHaveBeenCalledWith(nodes[0])
  })

  it('calls callbacks from placeholders, handles, and edge actions', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    const onHandle = vi.fn()
    const onAction = vi.fn()
    render(
      <>
        <PlaceholderNode label="step" onAdd={onAdd} />
        <LabeledHandle
          id="input"
          label="Input"
          position="left"
          type="target"
          onConnect={onHandle}
        />
        <ButtonHandle
          id="branch"
          label="Add branch"
          position="right"
          onConnect={onHandle}
        />
        <svg>
          <EdgeWithButton
            path="M 0 0 L 100 0"
            actionLabel="Edit edge"
            onAction={onAction}
          />
        </svg>
      </>,
    )

    await user.click(screen.getByRole('button', { name: 'Add step' }))
    await user.click(
      screen.getByRole('button', { name: 'target handle Input' }),
    )
    await user.click(screen.getByRole('button', { name: 'Add branch' }))
    await user.click(screen.getByRole('button', { name: 'Edit edge' }))

    expect(onAdd).toHaveBeenCalledOnce()
    expect(onHandle).toHaveBeenNthCalledWith(1, 'input')
    expect(onHandle).toHaveBeenNthCalledWith(2, 'branch')
    expect(onAction).toHaveBeenCalledOnce()
  })
})
