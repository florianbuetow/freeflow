import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  Background,
  BUILTIN_THEMES,
  Controls,
  createThemeRegistry,
  defineTheme,
  Freeflow,
  FreeflowThemeProvider,
  getTheme,
  listThemes,
  MiniMap,
  registerTheme,
  resolveTheme,
  themeToCss,
  useFreeflowTheme,
} from '../index'
import { THEMED_NODE_TYPES } from '../../ui/themedNodeTypes'

describe('Freeflow pluggable theme engine', () => {
  it('ships all 9 built-in themes with complete tokens and configs', () => {
    const ids = BUILTIN_THEMES.map((t) => t.id)
    expect(ids).toEqual([
      'flowchart',
      'builder',
      'sage',
      'violet',
      'charcoal',
      'paper',
      'blueprint',
      'brutal',
      'swiss',
    ])
    expect(listThemes().length).toBeGreaterThanOrEqual(9)
    expect(getTheme('violet').scheme).toBe('dark')
    expect(getTheme('charcoal').scheme).toBe('dark')
    expect(getTheme('brutal').background.variant).toBe('cross')
    expect(getTheme('brutal').edges.smoothstepRadius).toBe(0)
    expect(getTheme('swiss').edges.smoothstepRadius).toBe(0)
    expect(getTheme('sage').edges.hideArrowheads).toBe(true)
    expect(getTheme('sage').edges.dash).toBe('8 6')
  })

  it('validates custom theme definitions and fails fast on invalid input', () => {
    expect(() =>
      defineTheme({
        id: '   ',
        name: 'Bad',
        background: { variant: 'dots', gap: 16, size: 1 },
        tokens: {},
      }),
    ).toThrow(/non-empty id/)

    expect(() =>
      defineTheme({
        id: 'bad-name',
        name: '',
        background: { variant: 'dots', gap: 16, size: 1 },
        tokens: {},
      }),
    ).toThrow(/non-empty name/)

    expect(() =>
      defineTheme({
        id: 'bad-gap',
        name: 'Bad Gap',
        background: { variant: 'dots', gap: 0, size: 1 },
        tokens: {},
      }),
    ).toThrow(/positive background gap/)

    expect(() =>
      defineTheme({
        id: 'bad-size',
        name: 'Bad Size',
        background: { variant: 'dots', gap: 16, size: -1 },
        tokens: {},
      }),
    ).toThrow(/positive background size/)

    expect(() => resolveTheme('does-not-exist')).toThrow(
      /Unknown Freeflow theme/,
    )
  })

  it('supports registering, resolving, unregistering, and serializing custom themes', () => {
    const custom = defineTheme({
      id: 'sunset-custom',
      name: 'Sunset',
      scheme: 'dark',
      className: 'ff-theme--sunset',
      css: '.ff-theme--sunset .ff-themed-card { letter-spacing: 0.04em; }',
      background: { variant: 'lines', gap: 32, size: 1 },
      edges: { smoothstepRadius: 4, dash: '4 4' },
      tokens: {
        '--ff-th-stage-bg': '#1a0e14',
        '--ff-th-card-bg': '#291520',
        '--ff-th-card-fg': '#ffe9f0',
        '--ff-th-brand': '#ff6b9a',
        '--ff-th-wire-stroke': '#ff8eb3',
        '--ff-th-wire-width': '2',
      },
    })

    const registry = createThemeRegistry(BUILTIN_THEMES)
    expect(registry.has('sunset-custom')).toBe(false)
    registry.register(custom)
    expect(registry.has('sunset-custom')).toBe(true)
    expect(registry.resolve('sunset-custom')).toBe(custom)
    expect(registry.resolve(custom)).toBe(custom)
    expect(custom.tokens['--ff-canvas']).toBe('#1a0e14')
    expect(custom.tokens['--ff-edge-width']).toBe('2px')

    const css = themeToCss(custom)
    expect(css).toContain('.ff-theme--sunset-custom {')
    expect(css).toContain('--ff-th-stage-bg: #1a0e14;')
    expect(css).toContain('letter-spacing: 0.04em;')

    expect(registry.unregister('sunset-custom')).toBe(true)
    expect(registry.has('sunset-custom')).toBe(false)

    // Top-level registerTheme registers into default registry
    registerTheme(custom)
    expect(getTheme('sunset-custom').name).toBe('Sunset')
  })

  it('propagates theme via FreeflowThemeProvider and <Freeflow theme=...>', () => {
    function Probe() {
      const active = useFreeflowTheme()
      return <span data-testid="theme-probe">{active?.id ?? 'none'}</span>
    }

    const { container, rerender } = render(
      <FreeflowThemeProvider theme="blueprint">
        <Probe />
      </FreeflowThemeProvider>,
    )
    expect(screen.getByText('blueprint')).toBeVisible()
    expect(
      container.querySelector('[data-ff-theme="blueprint"]'),
    ).toHaveAttribute('data-ff-theme-scheme', 'light')

    rerender(
      <div style={{ width: 600, height: 400 }}>
        <Freeflow
          theme="brutal"
          nodes={[
            {
              id: 'n1',
              type: 'themedCard',
              position: { x: 20, y: 20 },
              data: {
                kind: 'worker',
                title: 'Coordinator',
                subtitle: 'Sequences rollout',
                status: 'active',
                meta: 'v1',
              },
            },
            {
              id: 'd1',
              type: 'themedDecision',
              position: { x: 300, y: 20 },
              data: { title: 'Gate' },
            },
            {
              id: 'l1',
              type: 'themedLane',
              position: { x: 0, y: 0 },
              data: { title: 'Stage' },
              style: { width: 500, height: 300 },
            },
            {
              id: 'note1',
              type: 'themedNote',
              position: { x: 20, y: 200 },
              data: { title: 'Note', body: 'Sample' },
            },
          ]}
          edges={[
            {
              id: 'e1',
              source: 'n1',
              target: 'd1',
              type: 'smoothstep',
              label: 'next',
              animated: true,
              markerEnd: { type: 'arrowclosed' },
            },
          ]}
          nodeTypes={THEMED_NODE_TYPES}
        >
          <Background />
          <Controls />
          <MiniMap />
        </Freeflow>
      </div>,
    )

    const root = container.querySelector('.freeflow')
    expect(root).toHaveClass('ff-theme', 'ff-theme--brutal')
    expect(root).toHaveAttribute('data-ff-theme', 'brutal')
    expect(screen.getByText('Coordinator')).toBeVisible()
    expect(screen.getByText('Gate')).toBeVisible()
    expect(screen.getByText('Stage')).toBeVisible()
    expect(screen.getByText('Sample')).toBeVisible()
    // Brutalist smoothstep uses borderRadius: 0 (no Q curves)
    const edgePath = container.querySelector('.freeflow__edge-path')
    expect(edgePath?.getAttribute('d')).not.toContain('Q')
  })
})
