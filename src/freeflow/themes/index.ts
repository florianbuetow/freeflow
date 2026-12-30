import './themes.css'

export type {
  BuiltinThemeId,
  FreeflowTheme,
  FreeflowThemeInput,
  ThemeBackgroundConfig,
  ThemeBackgroundVariant,
  ThemeEdgeConfig,
  ThemeMiniMapConfig,
  ThemeNodeKind,
  ThemeNodeStatus,
  ThemeScheme,
} from './types'
export {
  BASE_THEME_TOKENS,
  ThemeRegistry,
  createThemeRegistry,
  defineTheme,
  themeToCss,
} from './registry'
export {
  BUILTIN_THEMES,
  blueprintTheme,
  brutalTheme,
  builderTheme,
  charcoalTheme,
  defaultThemeRegistry,
  flowchartTheme,
  getTheme,
  listThemes,
  paperTheme,
  registerTheme,
  resolveTheme,
  sageTheme,
  swissTheme,
  violetTheme,
} from './presets'
export { FreeflowThemeProvider, FreeflowThemeScope } from './context'
export type { FreeflowThemeProviderProps } from './context'
export { themeStyleVariables, useFreeflowTheme } from './themeContext'
