import { describe, expect, it } from 'vitest'

import { BUILTIN_THEMES, CLASSIC_THEME } from '@/domain/theme'

import { resolveExportTheme } from './options'

describe('export theme resolution', () => {
  it('keeps the current theme by default', () => {
    const dark = BUILTIN_THEMES.find((theme) => theme.mode === 'dark')!

    expect(resolveExportTheme(dark, 'current')).toBe(dark)
    expect(resolveExportTheme(CLASSIC_THEME, 'current')).toBe(CLASSIC_THEME)
  })

  it('keeps a matching light or dark theme', () => {
    const dark = BUILTIN_THEMES.find((theme) => theme.mode === 'dark')!

    expect(resolveExportTheme(CLASSIC_THEME, 'light')).toBe(CLASSIC_THEME)
    expect(resolveExportTheme(dark, 'dark')).toBe(dark)
  })

  it('falls back to a light or dark theme when the mode differs', () => {
    const dark = BUILTIN_THEMES.find((theme) => theme.mode === 'dark')!

    expect(resolveExportTheme(dark, 'light')).toBe(CLASSIC_THEME)
    expect(resolveExportTheme(CLASSIC_THEME, 'dark')).toBe(dark)
  })
})
