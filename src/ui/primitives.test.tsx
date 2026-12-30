import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FreeflowProvider } from '../freeflow/index'
import { exampleDownloads, demoDownloads } from '../export/downloadCatalog'
import { ComponentDemo } from '../ui-showcase/CatalogSpecimens'
import {
  PlaygroundDemo,
  PlaygroundDemoPicker,
} from '../ui-showcase/PlaygroundDemo'
import {
  CollapsibleNode,
  DynamicPortList,
  LoopEdge,
  ScopedPortal,
  ScopedPortalProvider,
  SelfConnectingEdge,
  StickyNoteNode,
  TypedHandle,
} from './primitives'
import { Position } from '../freeflow/index'

describe('UI graph primitives and live canvas demos', () => {
  it('renders live interactive canvas demos for typed ports, loop edges, sticky notes, collapsible nodes, dynamic ports, subflows, multi-output, and portal variables', async () => {
    const user = userEvent.setup()

    const { rerender } = render(
      <FreeflowProvider>
        <ComponentDemo id="component:typed-ports" />
      </FreeflowProvider>,
    )
    expect(screen.getByText('Source outputs')).toBeInTheDocument()
    expect(screen.getByText('Target inputs')).toBeInTheDocument()

    rerender(
      <FreeflowProvider>
        <ComponentDemo id="component:loop-edges" />
      </FreeflowProvider>,
    )
    expect(screen.getByText(/Valid \(explicit loop edge\)/)).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: /Treat feedback as normal edge/i }),
    )
    expect(
      screen.getByText(/Blocked \(uncontrolled cycle\)/),
    ).toBeInTheDocument()

    rerender(
      <FreeflowProvider>
        <ComponentDemo id="component:sticky-notes" />
      </FreeflowProvider>,
    )
    await user.click(screen.getByRole('button', { name: '+ Add note' }))
    expect(screen.getAllByLabelText('Sticky note text')).toHaveLength(3)

    rerender(
      <FreeflowProvider>
        <ComponentDemo id="component:collapsible-nodes" />
      </FreeflowProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Toggle all' }))
    expect(screen.getAllByRole('button', { name: 'Expand' })).toHaveLength(2)

    rerender(
      <FreeflowProvider>
        <ComponentDemo id="component:dynamic-ports" />
      </FreeflowProvider>,
    )
    await user.click(screen.getByLabelText('Remove Reject'))
    expect(
      screen.getByText(/1 dynamic ports · 1 connected edges/),
    ).toBeInTheDocument()

    rerender(
      <FreeflowProvider>
        <ComponentDemo id="component:subflow-collapse" />
      </FreeflowProvider>,
    )
    await user.click(
      screen.getByRole('button', { name: /Collapse 2 nodes into subflow/i }),
    )
    expect(
      screen.getByRole('button', { name: 'Expand subflow' }),
    ).toBeInTheDocument()

    rerender(
      <FreeflowProvider>
        <ComponentDemo id="component:multi-output" />
      </FreeflowProvider>,
    )
    await user.selectOptions(
      screen.getByLabelText('Active output port'),
      'text',
    )
    expect(
      screen.getByText(/Approved 12 GPUs for request REQ-7104/),
    ).toBeInTheDocument()

    rerender(
      <FreeflowProvider>
        <ComponentDemo id="component:portal-variables" />
      </FreeflowProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Open portal' }))
    expect(screen.getByText(/Rendered inside scoped/i)).toBeInTheDocument()
  })

  it('mounts ScopedPortal children into a dedicated themed portal container', () => {
    const onMounted = vi.fn()
    render(
      <ScopedPortalProvider className="ff-test-portal" theme="dark">
        <ScopedPortal>
          <output ref={onMounted}>Portal content</output>
        </ScopedPortal>
      </ScopedPortalProvider>,
    )
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Portal content')
    expect(status.parentElement?.className).toBe('ff-test-portal')
    expect(status.parentElement?.dataset.ffTheme).toBe('dark')
  })

  it('renders static component demos and exercises interactive buttons', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<ComponentDemo id="component:base" />)
    await user.click(screen.getByRole('button', { name: 'Run action' }))
    expect(
      screen.getByText('Started the Build release action.'),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Approve review request' }),
    )
    expect(screen.getByText('Review request approved.')).toBeInTheDocument()

    rerender(<ComponentDemo id="component:nodes" />)
    expect(screen.getByText('Idle')).toBeInTheDocument()
    expect(screen.getByText('Waiting')).toBeInTheDocument()
    expect(screen.getByText('Completed')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Add workflow step/i }))
    expect(screen.getByText('Workflow step 1')).toBeInTheDocument()

    rerender(<ComponentDemo id="component:handles" />)
    await user.click(screen.getByRole('button', { name: 'Add branch' }))

    rerender(<ComponentDemo id="component:edges" />)
    await user.click(screen.getByRole('button', { name: 'Edit edge' }))
  })

  it('exercises TypedHandle, LoopEdge, SelfConnectingEdge, CollapsibleNode, StickyNoteNode, and DynamicPortList directly', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const onToggle = vi.fn()
    const onNoteText = vi.fn()
    const onColor = vi.fn()
    const onAdd = vi.fn()
    const onRemove = vi.fn()

    render(
      <div>
        <TypedHandle
          id="h-src"
          type="source"
          position={Position.Right}
          portType="text"
          label="Reply"
          selected
          onSelect={onSelect}
        />
        <TypedHandle
          id="h-tgt"
          type="target"
          position={Position.Left}
          portType="json"
          label="Payload"
          incompatible
          onSelect={onSelect}
        />
        <TypedHandle
          id="h-ok"
          type="target"
          position={Position.Left}
          portType="text"
          label="Prompt"
          compatible
          showLabel={false}
          onSelect={onSelect}
        />
        <svg>
          <LoopEdge
            sourceX={200}
            sourceY={100}
            targetX={50}
            targetY={100}
            endpoint="arrow"
            label="Retry"
          />
          <LoopEdge
            sourceX={200}
            sourceY={140}
            targetX={50}
            targetY={140}
            endpoint="circle"
          />
          <SelfConnectingEdge x={120} y={100} endpoint="arrow" label="Self" />
          <SelfConnectingEdge x={180} y={100} endpoint="circle" />
        </svg>
        <CollapsibleNode
          title="Step"
          collapsed={false}
          onToggle={onToggle}
          ports={[
            { id: 'in', label: 'In', direction: 'input', portType: 'text' },
            { id: 'out', label: 'Out', direction: 'output', portType: 'json' },
          ]}
        >
          <span>Body content</span>
        </CollapsibleNode>
        <CollapsibleNode
          title="Step Collapsed"
          collapsed
          onToggle={onToggle}
          ports={[
            { id: 'in', label: 'In', direction: 'input', portType: 'text' },
            { id: 'out', label: 'Out', direction: 'output', portType: 'json' },
          ]}
        >
          <span>Hidden body</span>
        </CollapsibleNode>
        <StickyNoteNode
          text="Note"
          color="#fef08a"
          onChangeText={onNoteText}
          onChangeColor={onColor}
        />
        <DynamicPortList
          items={[{ id: 'p1', label: 'Branch A', portType: 'text' }]}
          onAdd={onAdd}
          onRemove={onRemove}
        />
      </div>,
    )

    await user.click(screen.getByRole('button', { name: 'Reply (Text)' }))
    expect(onSelect).toHaveBeenCalledWith('h-src', 'text')
    await user.click(screen.getByRole('button', { name: 'Minimize' }))
    expect(onToggle).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '+ Add port' }))
    expect(onAdd).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Remove Branch A' }))
    expect(onRemove).toHaveBeenCalledWith('p1')
    await user.click(
      screen.getByRole('button', { name: 'Set note color Blue' }),
    )
    expect(onColor).toHaveBeenCalled()
    await user.type(screen.getByLabelText('Sticky note text'), '!')
    expect(onNoteText).toHaveBeenCalled()
  })

  it('exercises PlaygroundDemoPicker and PlaygroundDemo routing branches', async () => {
    const user = userEvent.setup()
    const choose = vi.fn()
    const navigate = vi.fn()
    const { rerender } = render(
      <>
        <PlaygroundDemoPicker value="custom" choose={choose} />
        <PlaygroundDemo
          selection={{ demo: 'component:base' }}
          navigate={navigate}
        />
      </>,
    )
    await user.selectOptions(screen.getByLabelText(/Try a demo/i), 'examples')
    expect(choose).toHaveBeenCalledWith('examples')

    rerender(
      <PlaygroundDemo selection={{ demo: 'examples' }} navigate={navigate} />,
    )
    rerender(
      <PlaygroundDemo
        selection={{ demo: 'examples', example: 'auto-layout' }}
        navigate={navigate}
      />,
    )
    rerender(
      <PlaygroundDemo selection={{ demo: 'workspace' }} navigate={navigate} />,
    )
    rerender(<PlaygroundDemo selection={{ demo: 'ai' }} navigate={navigate} />)
    rerender(
      <PlaygroundDemo
        selection={{ demo: `example:${exampleDownloads[0]}` }}
        navigate={navigate}
      />,
    )
    rerender(
      <PlaygroundDemo
        selection={{ demo: `example:${demoDownloads[0]}` }}
        navigate={navigate}
      />,
    )
    rerender(
      <PlaygroundDemo
        selection={{ demo: 'native:feature-overview' }}
        navigate={navigate}
      />,
    )
    expect(() =>
      render(
        <PlaygroundDemo
          selection={{ demo: 'unknown-id' }}
          navigate={navigate}
        />,
      ),
    ).toThrow(/Unknown playground demo/)
  })
})
