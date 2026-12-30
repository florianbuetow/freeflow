import type { BuiltinEdgePathKind } from '../paths'

export type ThemeScheme = 'light' | 'dark'
export type ThemeBackgroundVariant = 'dots' | 'lines' | 'cross'

export type ThemeNodeKind =
  'trigger' | 'task' | 'data' | 'worker' | 'ai' | 'verify' | 'target' | 'gate'

export type ThemeNodeStatus = 'active' | 'warning' | 'standby'

export type BuiltinThemeId =
  | 'flowchart'
  | 'builder'
  | 'sage'
  | 'violet'
  | 'charcoal'
  | 'paper'
  | 'blueprint'
  | 'brutal'
  | 'swiss'

export interface ThemeBackgroundConfig {
  variant: ThemeBackgroundVariant
  gap: number
  size: number
}

export interface ThemeEdgeConfig {
  defaultType?: BuiltinEdgePathKind
  smoothstepRadius: number
  dash?: string
  hideArrowheads?: boolean
}

export interface ThemeMiniMapConfig {
  maskColor: string
  nodeBorderRadius: number
}

export interface FreeflowTheme {
  readonly id: string
  readonly name: string
  readonly scheme: ThemeScheme
  readonly swatches: readonly [string, string, string]
  readonly background: Readonly<ThemeBackgroundConfig>
  readonly edges: Readonly<ThemeEdgeConfig>
  readonly minimap: Readonly<ThemeMiniMapConfig>
  readonly className?: string
  readonly css?: string
  readonly tokens: Readonly<Record<string, string>>
}

export interface FreeflowThemeInput {
  id: string
  name: string
  scheme?: ThemeScheme
  swatches?: readonly [string, string, string]
  background: ThemeBackgroundConfig
  edges?: Partial<ThemeEdgeConfig>
  minimap?: Partial<ThemeMiniMapConfig>
  className?: string
  css?: string
  tokens: Record<string, string>
}
