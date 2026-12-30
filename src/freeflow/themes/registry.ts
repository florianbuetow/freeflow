import type { FreeflowTheme, FreeflowThemeInput } from './types'

export const BASE_THEME_TOKENS: Readonly<Record<string, string>> =
  Object.freeze({
    '--ff-th-tag-bg': '#ffffff',
    '--ff-th-tag-fg': '#334155',
    '--ff-th-port-bg': '#ffffff',
    '--ff-th-port-border': '1.5px solid #94a3b8',
    '--ff-th-port-radius': '999px',
    '--ff-th-port-size': '8px',
    '--ff-th-glyph-border': 'none',
    '--ff-th-glyph-tint': '14%',
    '--ff-th-gate-tint': '18%',
    '--ff-th-gate-radius': '6px',
    '--ff-th-chip-radius': '999px',
    '--ff-th-chip-fg': '#0f172a',
    '--ff-th-head-weight': '600',
    '--ff-th-head-tracking': '0',
    '--ff-th-group-stroke-w': '1px',
    '--ff-th-group-stroke-style': 'solid',
    '--ff-th-group-weight': '600',
    '--ff-th-group-tracking': '0',
    '--ff-th-group-transform': 'none',
    '--ff-th-group-pill-bg': 'transparent',
    '--ff-th-group-pill-pad': '0',
    '--ff-th-callout-tilt': '0deg',
    '--ff-th-status-active': '#15803d',
    '--ff-th-status-warning': '#c26a0a',
    '--ff-th-status-standby': '#64748b',
  })

const CORE_TOKEN_BRIDGE: ReadonlyArray<readonly [string, string]> = [
  ['--ff-th-stage-bg', '--ff-canvas'],
  ['--ff-th-card-bg', '--ff-surface'],
  ['--ff-th-bar-bg', '--ff-surface-subtle'],
  ['--ff-th-card-fg', '--ff-text'],
  ['--ff-th-card-muted', '--ff-text-muted'],
  ['--ff-th-card-stroke', '--ff-border'],
  ['--ff-th-brand', '--ff-accent'],
  ['--ff-th-stage-grid', '--ff-grid-color'],
  ['--ff-th-wire-stroke', '--ff-edge-stroke'],
  ['--ff-th-font-body', '--ff-font-sans'],
  ['--ff-th-card-radius', '--ff-radius-md'],
  ['--ff-th-card-elevation', '--ff-shadow-node'],
  ['--ff-th-card-elevation', '--ff-shadow-panel'],
  ['--ff-th-port-size', '--ff-handle-size'],
]

function bridgeCoreTokens(
  merged: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = { ...merged }
  for (const [sourceKey, targetKey] of CORE_TOKEN_BRIDGE) {
    if (merged[sourceKey] !== undefined && out[targetKey] === undefined) {
      out[targetKey] = merged[sourceKey]
    }
  }
  if (
    merged['--ff-th-wire-width'] !== undefined &&
    out['--ff-edge-width'] === undefined
  ) {
    const raw = merged['--ff-th-wire-width']
    out['--ff-edge-width'] = /px$/.test(raw) ? raw : `${raw}px`
  }
  return out
}

export function defineTheme(input: FreeflowThemeInput): FreeflowTheme {
  const id = input.id.trim()
  if (!id) {
    throw new Error('Freeflow theme requires a non-empty id')
  }
  const name = input.name.trim()
  if (!name) {
    throw new Error(`Freeflow theme "${id}" requires a non-empty name`)
  }
  if (!Number.isFinite(input.background.gap) || input.background.gap <= 0) {
    throw new Error(`Freeflow theme "${id}" requires a positive background gap`)
  }
  if (!Number.isFinite(input.background.size) || input.background.size <= 0) {
    throw new Error(
      `Freeflow theme "${id}" requires a positive background size`,
    )
  }

  const scheme = input.scheme ?? 'light'
  const merged = bridgeCoreTokens({
    ...BASE_THEME_TOKENS,
    ...input.tokens,
  })

  const swatches: readonly [string, string, string] = input.swatches ?? [
    merged['--ff-th-stage-bg'] ?? '#ffffff',
    merged['--ff-th-role-worker'] ?? merged['--ff-th-brand'] ?? '#1d4ed8',
    merged['--ff-th-brand'] ?? '#1d4ed8',
  ]

  return Object.freeze({
    id,
    name,
    scheme,
    swatches,
    background: Object.freeze({ ...input.background }),
    edges: Object.freeze({
      smoothstepRadius: input.edges?.smoothstepRadius ?? 10,
      ...(input.edges?.defaultType
        ? { defaultType: input.edges.defaultType }
        : {}),
      ...(input.edges?.dash ? { dash: input.edges.dash } : {}),
      ...(input.edges?.hideArrowheads ? { hideArrowheads: true } : {}),
    }),
    minimap: Object.freeze({
      maskColor:
        input.minimap?.maskColor ??
        (scheme === 'dark'
          ? 'rgba(15, 23, 42, 0.34)'
          : 'rgba(15, 23, 42, 0.05)'),
      nodeBorderRadius: input.minimap?.nodeBorderRadius ?? 3,
    }),
    ...(input.className ? { className: input.className } : {}),
    ...(input.css ? { css: input.css } : {}),
    tokens: Object.freeze(merged),
  })
}

export class ThemeRegistry {
  private readonly themes = new Map<string, FreeflowTheme>()

  constructor(initial: readonly FreeflowTheme[] = []) {
    for (const theme of initial) {
      this.themes.set(theme.id, theme)
    }
  }

  register(theme: FreeflowTheme): FreeflowTheme {
    this.themes.set(theme.id, theme)
    return theme
  }

  unregister(id: string): boolean {
    return this.themes.delete(id)
  }

  has(id: string): boolean {
    return this.themes.has(id)
  }

  get(id: string): FreeflowTheme {
    const found = this.themes.get(id)
    if (!found) {
      throw new Error(`Unknown Freeflow theme "${id}"`)
    }
    return found
  }

  list(): readonly FreeflowTheme[] {
    return [...this.themes.values()]
  }

  resolve(theme: string | FreeflowTheme): FreeflowTheme {
    return typeof theme === 'string' ? this.get(theme) : theme
  }
}

export function createThemeRegistry(
  initial: readonly FreeflowTheme[] = [],
): ThemeRegistry {
  return new ThemeRegistry(initial)
}

export function themeToCss(theme: FreeflowTheme, selector?: string): string {
  const target = selector ?? `.ff-theme--${theme.id}`
  const lines = Object.entries(theme.tokens)
    .filter(([key]) => key.startsWith('--ff-th-'))
    .map(([key, value]) => `  ${key}: ${value};`)
  const block = `${target} {\n${lines.join('\n')}\n}`
  return theme.css ? `${block}\n\n${theme.css}` : block
}
