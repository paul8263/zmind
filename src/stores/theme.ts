import { defineStore } from 'pinia'

import {
  BUILTIN_THEMES,
  loadCustomThemes,
  saveCustomThemes,
  type MindMapTheme,
} from '@/domain/theme'
import type { MindMapWorkbook } from '@/domain/model/types'

export const useThemeStore = defineStore('theme', {
  state: () => ({
    customThemes: loadCustomThemes(),
    documentThemes: [] as MindMapTheme[],
    previewTheme: null as MindMapTheme | null,
  }),
  getters: {
    allThemes(state): MindMapTheme[] {
      const documentIds = new Set(state.documentThemes.map((theme) => theme.id))
      return [
        ...BUILTIN_THEMES,
        ...state.documentThemes.map((theme) =>
          state.previewTheme?.id === theme.id ? state.previewTheme : theme,
        ),
        ...state.customThemes
          .filter((theme) => !documentIds.has(theme.id))
          .map((theme) => (state.previewTheme?.id === theme.id ? state.previewTheme : theme)),
      ]
    },
    byId(state) {
      return (id: string): MindMapTheme => {
        if (state.previewTheme?.id === id) return state.previewTheme
        const documentTheme = state.documentThemes.find((theme) => theme.id === id)
        if (documentTheme) return documentTheme
        return (
          state.customThemes.find((theme) => theme.id === id) ??
          BUILTIN_THEMES.find((theme) => theme.id === id) ??
          BUILTIN_THEMES[0]
        )
      }
    },
  },
  actions: {
    setDocumentThemes(themes: MindMapTheme[]) {
      this.documentThemes = themes.map((theme) => ({ ...theme, builtin: false }))
      this.previewTheme = null
    },
    addDocumentTheme(theme: MindMapTheme) {
      const next = { ...theme, builtin: false }
      const index = this.documentThemes.findIndex((item) => item.id === theme.id)
      if (index >= 0) this.documentThemes[index] = next
      else this.documentThemes.push(next)
      if (this.previewTheme?.id === theme.id) this.previewTheme = null
    },
    resolveCommitted(id: string): MindMapTheme {
      return (
        this.documentThemes.find((theme) => theme.id === id) ??
        this.customThemes.find((theme) => theme.id === id) ??
        BUILTIN_THEMES.find((theme) => theme.id === id) ??
        BUILTIN_THEMES[0]
      )
    },
    collectDocumentThemes(workbook: MindMapWorkbook): MindMapTheme[] {
      const ids = new Set(workbook.sheets.map((sheet) => sheet.themeId))
      const themes: MindMapTheme[] = []
      for (const id of ids) {
        const theme = this.resolveCommitted(id)
        if (!theme.builtin) themes.push(theme)
      }
      return themes
    },
    previewCustom(theme: MindMapTheme) {
      this.previewTheme = { ...theme, builtin: false }
    },
    clearPreview() {
      this.previewTheme = null
    },
    addCustom(theme: MindMapTheme) {
      const next = { ...theme, builtin: false }
      const index = this.customThemes.findIndex((item) => item.id === theme.id)

      if (index >= 0) this.customThemes[index] = next
      else this.customThemes.push(next)

      if (this.previewTheme?.id === theme.id) this.previewTheme = null
      saveCustomThemes(this.customThemes)
    },
    removeCustom(id: string) {
      this.customThemes = this.customThemes.filter((theme) => theme.id !== id)
      if (this.previewTheme?.id === id) this.previewTheme = null
      saveCustomThemes(this.customThemes)
    },
  },
})
