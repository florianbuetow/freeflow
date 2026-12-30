import { createRef } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import {
  BaseNode,
  BaseNodeContent,
  BaseNodeFooter,
  BaseNodeHeader,
  BaseNodeHeaderTitle,
} from './index'

it('composes the parts directly and forwards native refs, props and action events', async () => {
  const root = createRef<HTMLDivElement>(),
    header = createRef<HTMLElement>(),
    heading = createRef<HTMLHeadingElement>(),
    content = createRef<HTMLDivElement>(),
    footer = createRef<HTMLDivElement>(),
    action = vi.fn()
  render(
    <BaseNode
      ref={root}
      aria-labelledby="job"
      className="custom"
      title="Task details"
    >
      <BaseNodeHeader ref={header}>
        <BaseNodeHeaderTitle id="job" ref={heading}>
          Build
        </BaseNodeHeaderTitle>
      </BaseNodeHeader>
      <BaseNodeContent ref={content} style={{ padding: 0 }}>
        Queued
      </BaseNodeContent>
      <BaseNodeFooter ref={footer}>
        <button className="nodrag" onClick={action}>
          Run
        </button>
      </BaseNodeFooter>
    </BaseNode>,
  )
  expect(root.current).toHaveClass('ff-ui-base-node', 'custom')
  expect(root.current?.children).toHaveLength(3)
  expect(header.current?.parentElement).toBe(root.current)
  expect(heading.current).toBe(
    screen.getByRole('heading', { level: 3, name: 'Build' }),
  )
  expect(content.current).toHaveAttribute('data-slot', 'base-node-content')
  expect(footer.current).toHaveAttribute('data-slot', 'base-node-footer')
  const user = userEvent.setup()
  await user.tab()
  expect(root.current).toHaveFocus()
  await user.tab()
  await user.keyboard('{Enter}')
  expect(action).toHaveBeenCalledOnce()
})
it('supports a bare container and explicit focus settings', () => {
  const { container } = render(<BaseNode tabIndex={-1}>Note</BaseNode>)
  expect(container.firstElementChild).toHaveAttribute('tabindex', '-1')
  expect(container.firstElementChild?.children).toHaveLength(0)
})
