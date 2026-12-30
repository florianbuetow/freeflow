import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ThemePlaygroundExample from './ThemePlaygroundExample'

describe('ThemePlaygroundExample', () => {
  it('switches across all 9 themes, edge styles, animation, minimap, and copies CSS', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    const { container } = render(<ThemePlaygroundExample />)
    expect(
      container.querySelector('[data-active-theme="flowchart"]'),
    ).toBeInTheDocument()

    for (const [name, id] of [
      ['Builder', 'builder'],
      ['Sage', 'sage'],
      ['Violet glass', 'violet'],
      ['Charcoal', 'charcoal'],
      ['Paper', 'paper'],
      ['Blueprint', 'blueprint'],
      ['Brutalist', 'brutal'],
      ['Swiss', 'swiss'],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name }))
      expect(
        container.querySelector(`[data-active-theme="${id}"]`),
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    }

    // Edge style switcher
    fireEvent.change(screen.getByLabelText('Edge style'), {
      target: { value: 'straight' },
    })
    expect(screen.getByLabelText('Edge style')).toHaveValue('straight')

    // Animate & Minimap toggles
    const animateBox = screen.getByLabelText('Animate')
    expect(animateBox).toBeChecked()
    fireEvent.click(animateBox)
    expect(animateBox).not.toBeChecked()

    const minimapBox = screen.getByRole('checkbox', { name: 'Minimap' })
    expect(minimapBox).toBeChecked()
    fireEvent.click(minimapBox)
    expect(container.querySelector('.freeflow__minimap')).toBeNull()

    // Export theme CSS
    fireEvent.click(screen.getByRole('button', { name: 'Export theme CSS' }))
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('.ff-theme--swiss {'),
    )
  })
})
