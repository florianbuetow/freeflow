import { createContext, useContext, type CSSProperties } from 'react'
import type { FreeflowTheme } from './types'

export const FreeflowThemeContext = createContext<FreeflowTheme | null>(null)

export function useFreeflowTheme(): FreeflowTheme | null {
  return useContext(FreeflowThemeContext)
}

export function themeStyleVariables(theme: FreeflowTheme): CSSProperties {
  return {
    colorScheme: theme.scheme,
    ...(theme.tokens as Record<string, string>),
  } as CSSProperties
}
