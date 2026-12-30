import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DynamicGroupingDemo, SelectionGroupingDemo } from './GroupingDemo'
import { resizeGroups } from './groupingGeometry'

describe('Advanced grouping demos', () => {
  it.each(['Shift', 'Control', 'Meta'])(
    'groups a %s-click selection, sizes the parent, and ungroups it',
    async (modifier) => {
      const user = userEvent.setup()
      const { container } = render(<SelectionGroupingDemo />)

      await user.click(
        screen.getByRole('button', { name: 'Select Design node' }),
      )
      await user.keyboard(`{${modifier}>}`)
      await user.click(
        screen.getByRole('button', { name: 'Select Build node' }),
      )
      await user.keyboard(`{/${modifier}}`)

      await user.click(screen.getByRole('button', { name: 'Group Nodes' }))
      expect(screen.getByText('1 groups')).toBeInTheDocument()
      const parent = container.querySelector<HTMLElement>('.flow-node--group')
      if (!parent) throw new Error('Expected the grouped parent node')
      expect(Number.parseFloat(parent.style.width)).toBeGreaterThan(150)
      expect(Number.parseFloat(parent.style.height)).toBeGreaterThan(72)

      await user.click(screen.getByRole('button', { name: 'Ungroup' }))
      expect(screen.getByText('0 groups')).toBeInTheDocument()
      expect(container.querySelector('.flow-node--group')).toBeNull()
    },
  )

  it('attaches a dragged node to a highlighted group and detaches it outside', () => {
    render(<DynamicGroupingDemo />)
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    Object.assign(surface, {
      setPointerCapture() {},
      releasePointerCapture() {},
      hasPointerCapture() {
        return true
      },
    })

    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Select Research node' }),
      {
        pointerId: 7,
        button: 0,
        clientX: 180,
        clientY: 160,
      },
    )
    fireEvent.pointerMove(surface, {
      pointerId: 7,
      clientX: 500,
      clientY: 250,
    })
    expect(
      screen.getByLabelText('Delivery phase drop target'),
    ).toBeInTheDocument()
    fireEvent.pointerUp(surface, {
      pointerId: 7,
      clientX: 500,
      clientY: 250,
    })
    expect(
      screen.getByText('Research is inside Delivery phase'),
    ).toBeInTheDocument()

    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Select Research node' }),
      {
        pointerId: 8,
        button: 0,
        clientX: 500,
        clientY: 250,
      },
    )
    fireEvent.pointerMove(surface, {
      pointerId: 8,
      clientX: 120,
      clientY: 420,
    })
    fireEvent.pointerUp(surface, {
      pointerId: 8,
      clientX: 120,
      clientY: 420,
    })
    expect(screen.getByText('Research is top-level')).toBeInTheDocument()
  })

  it('resizes a parent around absolute-positioned children', () => {
    const graph = resizeGroups({
      nodes: [
        {
          id: 'group',
          kind: 'group',
          label: 'Group',
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          color: '#ffffff',
        },
        {
          id: 'child',
          parentId: 'group',
          kind: 'process',
          label: 'Child',
          x: 100,
          y: 130,
          width: 80,
          height: 40,
          color: '#ffffff',
        },
      ],
      edges: [],
    })
    expect(graph.nodes[0]).toMatchObject({
      x: 64,
      y: 78,
      width: 152,
      height: 128,
    })
  })
})
