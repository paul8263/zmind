import { BUILTIN_THEMES, CLASSIC_THEME, type MindMapTheme } from '@/domain/theme'

export type ExportThemeMode = 'current' | 'light' | 'dark'
export type ExportScope = 'document' | 'focus' | 'branch'

export interface ExportOptions {
  themeMode: ExportThemeMode
  transparent: boolean
  scope: ExportScope
}

export function resolveExportTheme(current: MindMapTheme, mode: ExportThemeMode): MindMapTheme {
  if (mode === 'current') return current
  if (mode === 'light') return current.mode === 'light' ? current : CLASSIC_THEME
  if (current.mode === 'dark') return current

  return BUILTIN_THEMES.find((theme) => theme.mode === 'dark') ?? current
}
