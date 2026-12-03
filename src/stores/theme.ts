import { defineStore } from 'pinia'

import {
  BUILTIN_THEMES,
  loadCustomThemes,
  saveCustomThemes,
  type MindMapTheme,
} from '@/domain/theme'

export const useThemeStore = defineStore('theme', {
  state: () => ({
    customThemes: loadCustomThemes(),
    previewTheme: null as MindMapTheme | null,
  }),
  getters: {
    allThemes(state): MindMapTheme[] {
      return [
        ...BUILTIN_THEMES,
        ...state.customThemes.map((theme) =>
          state.previewTheme?.id === theme.id ? state.previewTheme : theme,
        ),
      ]
    },
    byId(state) {
      return (id: string): MindMapTheme => {
        if (state.previewTheme?.id === id) return state.previewTheme
        return (
          [...BUILTIN_THEMES, ...state.customThemes].find((theme) => theme.id === id) ??
          BUILTIN_THEMES[0]
        )
      }
    },
  },
  actions: {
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
