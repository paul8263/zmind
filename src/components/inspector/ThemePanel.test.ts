import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { DEFAULT_THEME_ID, type MindMapTheme } from '@/domain/theme'
import { useDocumentStore } from '@/stores/document'
import { useThemeStore } from '@/stores/theme'

import ThemePanel from './ThemePanel.vue'

const CUSTOM_THEME: MindMapTheme = {
  id: 'custom-test',
  name: { zh: '测试主题', en: 'Test theme' },
  mode: 'light',
  canvasBg: '#ffffff',
  rootFill: '#111111',
  rootText: '#ffffff',
  branchText: '#ffffff',
  nodeFill: '#ffffff',
  nodeText: '#111111',
  branchPalette: ['#111111', '#222222', '#333333'],
  builtin: false,
}

describe('ThemePanel', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    localStorage.clear()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountPanel() {
    const themeStore = useThemeStore()
    themeStore.addCustom(CUSTOM_THEME)
    const docStore = useDocumentStore()
    docStore.setTheme(CUSTOM_THEME.id)
    const wrapper = mount(ThemePanel, { global: { plugins: [pinia] } })
    return { themeStore, docStore, wrapper }
  }

  it('asks for confirmation before deleting a custom theme', async () => {
    const { themeStore, docStore, wrapper } = mountPanel()

    await wrapper.get('[data-theme-delete]').trigger('click')
    expect(wrapper.find('[data-theme-delete-dialog]').exists()).toBe(true)
    expect(themeStore.customThemes).toHaveLength(1)

    await wrapper.get('[data-theme-delete-cancel]').trigger('click')
    expect(themeStore.customThemes).toHaveLength(1)
    expect(docStore.doc.themeId).toBe(CUSTOM_THEME.id)

    await wrapper.get('[data-theme-delete]').trigger('click')
    await wrapper.get('[data-theme-delete-confirm]').trigger('click')

    expect(themeStore.customThemes).toHaveLength(0)
    expect(docStore.doc.themeId).toBe(DEFAULT_THEME_ID)
  })

  it('edits an existing custom theme without creating another one', async () => {
    const { themeStore, wrapper } = mountPanel()

    await wrapper.get('[data-theme-edit]').trigger('click')
    await wrapper.get('[data-theme-name-input]').setValue('Edited theme')
    await wrapper.get('[data-theme-form]').trigger('submit')

    expect(themeStore.customThemes).toHaveLength(1)
    expect(themeStore.customThemes[0]?.id).toBe(CUSTOM_THEME.id)
    expect(themeStore.customThemes[0]?.name.zh).toBe('Edited theme')
    expect(themeStore.customThemes[0]?.name.en).toBe('Edited theme')
  })

  it('uses the shared color picker for theme colors', async () => {
    const { wrapper } = mountPanel()

    await wrapper.get('[data-theme-edit]').trigger('click')

    expect(wrapper.find('input[type="color"]').exists()).toBe(false)
    expect(wrapper.find('[data-color-row="theme-canvas"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-color-row^="theme-palette-"]')).toHaveLength(3)
  })
})
