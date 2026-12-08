import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { DEFAULT_THEME_ID, type MindMapTheme } from '@/domain/theme'
import { useDocumentStore } from '@/stores/document'
import { useThemeStore } from '@/stores/theme'
import { registerInspectorTabGuard, useUiStore } from '@/stores/ui'

import InspectorColorRow from './InspectorColorRow.vue'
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

  async function nextFrame() {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  }

  beforeEach(() => {
    localStorage.clear()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    registerInspectorTabGuard(null)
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

  it('previews color changes live and restores them on cancel', async () => {
    const { themeStore, docStore, wrapper } = mountPanel()

    await wrapper.get('[data-theme-edit]').trigger('click')
    const row = wrapper
      .findAllComponents(InspectorColorRow)
      .find((item) => item.props('name') === 'theme-canvas')
    row?.vm.$emit('change', '#123456')
    await nextTick()
    await nextFrame()

    expect(themeStore.byId(CUSTOM_THEME.id).canvasBg).toBe('#123456')
    expect(themeStore.previewTheme?.canvasBg).toBe('#123456')
    expect(docStore.doc.themeId).toBe(CUSTOM_THEME.id)

    await wrapper.get('[data-theme-cancel]').trigger('click')
    await nextTick()

    expect(themeStore.byId(CUSTOM_THEME.id).canvasBg).toBe(CUSTOM_THEME.canvasBg)
    expect(themeStore.previewTheme).toBeNull()
    expect(docStore.doc.themeId).toBe(CUSTOM_THEME.id)
  })

  it('switches the editor to another custom theme and closes it for a built-in theme', async () => {
    const { themeStore, docStore, wrapper } = mountPanel()
    themeStore.addCustom({
      ...CUSTOM_THEME,
      id: 'custom-second',
      name: { zh: '第二主题', en: 'Second theme' },
      canvasBg: '#eeeeee',
    })
    await nextTick()

    await wrapper.get('[data-theme-edit]').trigger('click')
    await wrapper.get('[data-theme-id="custom-second"] button').trigger('click')

    expect((wrapper.get('[data-theme-name-input]').element as HTMLInputElement).value).toBe(
      'Second theme',
    )
    expect(themeStore.previewTheme?.id).toBe('custom-second')
    expect(docStore.doc.themeId).toBe('custom-second')

    await wrapper.get('[data-theme-id="classic"]').trigger('click')

    expect(wrapper.find('[data-theme-form]').exists()).toBe(false)
    expect(themeStore.previewTheme).toBeNull()
    expect(docStore.doc.themeId).toBe('classic')
  })

  it('asks before discarding unsaved theme edits when switching', async () => {
    const { themeStore, docStore, wrapper } = mountPanel()

    await wrapper.get('[data-theme-edit]').trigger('click')
    const row = wrapper
      .findAllComponents(InspectorColorRow)
      .find((item) => item.props('name') === 'theme-canvas')
    row?.vm.$emit('change', '#123456')
    await nextTick()
    await nextFrame()

    await wrapper.get('[data-theme-id="classic"]').trigger('click')
    expect(wrapper.find('[data-theme-switch-dialog]').exists()).toBe(true)
    expect(wrapper.find('[data-theme-form]').exists()).toBe(true)
    expect(themeStore.previewTheme?.canvasBg).toBe('#123456')

    await wrapper.get('[data-theme-switch-cancel]').trigger('click')
    expect(wrapper.find('[data-theme-switch-dialog]').exists()).toBe(false)
    expect(wrapper.find('[data-theme-form]').exists()).toBe(true)
    expect(themeStore.previewTheme?.canvasBg).toBe('#123456')

    await wrapper.get('[data-theme-id="classic"]').trigger('click')
    await wrapper.get('[data-theme-switch-confirm]').trigger('click')

    expect(wrapper.find('[data-theme-form]').exists()).toBe(false)
    expect(themeStore.previewTheme).toBeNull()
    expect(docStore.doc.themeId).toBe('classic')
    expect(themeStore.byId(CUSTOM_THEME.id).canvasBg).toBe(CUSTOM_THEME.canvasBg)
  })

  it('edits document themes without changing the app theme library', async () => {
    const themeStore = useThemeStore()
    const documentTheme = {
      ...CUSTOM_THEME,
      id: 'document-test',
      name: { zh: '文档主题', en: 'Document theme' },
    }
    themeStore.setDocumentThemes([documentTheme])
    const docStore = useDocumentStore()
    docStore.setTheme(documentTheme.id)
    const wrapper = mount(ThemePanel, { global: { plugins: [pinia] } })

    expect(wrapper.find('[data-theme-source="document"]').exists()).toBe(true)
    expect(wrapper.find('[data-theme-source="app"]').exists()).toBe(false)

    await wrapper.get('[data-theme-source="document"] [data-theme-edit]').trigger('click')
    const row = wrapper
      .findAllComponents(InspectorColorRow)
      .find((item) => item.props('name') === 'theme-canvas')
    row?.vm.$emit('change', '#123456')
    await nextTick()
    await nextFrame()
    await wrapper.get('[data-theme-form]').trigger('submit')

    expect(themeStore.documentThemes[0]?.canvasBg).toBe('#123456')
    expect(themeStore.customThemes).toHaveLength(0)
    expect(docStore.doc.themeId).toBe(documentTheme.id)
  })

  it('can copy a document theme into the app theme library', async () => {
    const themeStore = useThemeStore()
    const documentTheme = {
      ...CUSTOM_THEME,
      id: 'document-test',
      name: { zh: '文档主题', en: 'Document theme' },
    }
    themeStore.setDocumentThemes([documentTheme])
    const docStore = useDocumentStore()
    docStore.setTheme(documentTheme.id)
    const wrapper = mount(ThemePanel, { global: { plugins: [pinia] } })

    await wrapper.get('[data-theme-source="document"] [data-theme-edit]').trigger('click')
    await wrapper.get('[data-theme-save-library]').setValue(true)
    await wrapper.get('[data-theme-form]').trigger('submit')

    expect(themeStore.documentThemes[0]?.id).toBe(documentTheme.id)
    expect(themeStore.customThemes).toHaveLength(1)
    expect(themeStore.customThemes[0]?.id).toBe(documentTheme.id)
  })

  it('confirms before leaving the theme tab with unsaved edits', async () => {
    const { themeStore, wrapper } = mountPanel()
    const uiStore = useUiStore()
    uiStore.inspectorTab = 'theme'

    await wrapper.get('[data-theme-edit]').trigger('click')
    const row = wrapper
      .findAllComponents(InspectorColorRow)
      .find((item) => item.props('name') === 'theme-canvas')
    row?.vm.$emit('change', '#123456')
    await nextTick()
    await nextFrame()

    uiStore.setInspectorTab('style')
    await nextTick()
    expect(uiStore.inspectorTab).toBe('theme')
    expect(wrapper.find('[data-theme-switch-dialog]').exists()).toBe(true)

    await wrapper.get('[data-theme-switch-cancel]').trigger('click')
    expect(uiStore.inspectorTab).toBe('theme')
    expect(themeStore.previewTheme?.canvasBg).toBe('#123456')

    uiStore.setInspectorTab('style')
    await nextTick()
    await wrapper.get('[data-theme-switch-confirm]').trigger('click')

    expect(uiStore.inspectorTab).toBe('style')
    expect(themeStore.previewTheme).toBeNull()
  })
})
