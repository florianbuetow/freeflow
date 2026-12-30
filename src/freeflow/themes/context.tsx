import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { defaultThemeRegistry } from './presets'
import type { ThemeRegistry } from './registry'
import { FreeflowThemeContext, themeStyleVariables } from './themeContext'
import type { FreeflowTheme } from './types'

export interface FreeflowThemeProviderProps {
  theme: string | FreeflowTheme
  registry?: ThemeRegistry
  className?: string
  style?: CSSProperties
  children: ReactNode
}

export function FreeflowThemeProvider({
  theme,
  registry = defaultThemeRegistry,
  className,
  style,
  children,
}: FreeflowThemeProviderProps) {
  const resolved = useMemo(() => registry.resolve(theme), [registry, theme])
  const inlineStyle = useMemo(
    () => ({ ...themeStyleVariables(resolved), ...style }),
    [resolved, style],
  )
  const classes = ['ff-theme', resolved.className, className]
    .filter(Boolean)
    .join(' ')

  return (
    <FreeflowThemeContext.Provider value={resolved}>
      {resolved.css ? (
        <style data-ff-theme-style={resolved.id}>{resolved.css}</style>
      ) : null}
      <div
        className={classes}
        data-ff-theme={resolved.id}
        data-ff-theme-scheme={resolved.scheme}
        style={inlineStyle}
      >
        {children}
      </div>
    </FreeflowThemeContext.Provider>
  )
}

export function FreeflowThemeScope({
  theme,
  children,
}: {
  theme: FreeflowTheme | null
  children: ReactNode
}) {
  return (
    <FreeflowThemeContext.Provider value={theme}>
      {theme?.css ? (
        <style data-ff-theme-style={theme.id}>{theme.css}</style>
      ) : null}
      {children}
    </FreeflowThemeContext.Provider>
  )
}
