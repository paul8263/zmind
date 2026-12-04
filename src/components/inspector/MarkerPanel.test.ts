import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDocumentStore } from '@/stores/document'
import { useUiStore } from '@/stores/ui'

import MarkerPanel from './MarkerPanel.vue'

describe('MarkerPanel', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountPanel() {
    const store = useDocumentStore()
    store.select(store.doc.root.id)
    const wrapper = mount(MarkerPanel, { global: { plugins: [pinia] } })
    return { store, wrapper }
  }

  it('shows every category as a vertical section without tabs', () => {
    const { wrapper } = mountPanel()

    expect(wrapper.findAll('[data-marker-section]')).toHaveLength(7)
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(0)
  })

  it('lists color variants directly for the star category', () => {
    const { wrapper } = mountPanel()
    const options = wrapper.findAll('[data-marker-section="star"] [data-marker-option]')

    expect(options.map((option) => option.attributes('data-marker-option'))).toEqual([
      'star|red|',
      'star|orange|',
      'star|yellow|',
      'star|green|',
      'star|blue|',
      'star|purple|',
      'star|gray|',
    ])
  })

  it('offers seven fixed-color priority levels', () => {
    const { wrapper } = mountPanel()
    const options = wrapper.findAll('[data-marker-section="priority"] [data-marker-option]')

    expect(options.map((option) => option.attributes('data-marker-option'))).toEqual([
      'priority|red|1',
      'priority|orange|2',
      'priority|yellow|3',
      'priority|green|4',
      'priority|blue|5',
      'priority|purple|6',
      'priority|gray|7',
    ])
  })

  it('groups priority and progress into task attributes', () => {
    const { wrapper } = mountPanel()

    expect(wrapper.find('[data-marker-task-attributes]').exists()).toBe(true)
    expect(
      wrapper.find('[data-marker-task-attributes] [data-marker-section="priority"]').exists(),
    ).toBe(true)
    expect(
      wrapper.find('[data-marker-task-attributes] [data-marker-section="progress"]').exists(),
    ).toBe(true)

    expect(wrapper.find('[data-marker-decorative] [data-marker-section="solid"]').exists()).toBe(
      true,
    )
    expect(wrapper.find('[data-marker-decorative] [data-marker-section="symbol"]').exists()).toBe(
      true,
    )
    expect(wrapper.find('[data-marker-decorative] [data-marker-section="priority"]').exists()).toBe(
      false,
    )
  })

  it('summarizes task markers and opens the task view', async () => {
    const { store, wrapper } = mountPanel()
    const uiStore = useUiStore()
    uiStore.setLocale('zh')

    await wrapper.find('[data-marker-option="priority|orange|2"]').trigger('click')
    await wrapper.find('[data-marker-option="progress||50"]').trigger('click')

    const summary = wrapper.find('[data-marker-task-summary]')
    expect(summary.text()).toContain('P2')
    expect(summary.text()).toContain('50%')
    expect(summary.text()).toContain('进行中')

    await wrapper.find('[data-marker-open-tasks]').trigger('click')
    expect(uiStore.taskViewOpen).toBe(true)
    expect(store.selectedNode?.markers).toHaveLength(2)
  })

  it('selects a symbol first and then its color', async () => {
    const { store, wrapper } = mountPanel()

    expect(wrapper.findAll('[data-marker-symbol]')).toHaveLength(11)
    expect(wrapper.findAll('[data-marker-symbol-color]')).toHaveLength(7)
    expect(
      wrapper.find('[data-marker-symbol="lightbulb"]').attributes('data-marker-color-preview'),
    ).toBe('blue')
    expect(
      wrapper.find('[data-marker-symbol-color="green"]').attributes('data-marker-symbol-preview'),
    ).toBe('heart')

    await wrapper.find('[data-marker-symbol="lightbulb"]').trigger('click')
    expect(store.selectedNode?.markers).toEqual([
      { type: 'symbol', color: 'blue', value: 'lightbulb' },
    ])
    expect(
      wrapper.find('[data-marker-symbol-color="green"]').attributes('data-marker-symbol-preview'),
    ).toBe('lightbulb')

    await wrapper.find('[data-marker-symbol-color="green"]').trigger('click')
    expect(store.selectedNode?.markers).toEqual([
      { type: 'symbol', color: 'green', value: 'lightbulb' },
    ])
    expect(
      wrapper.find('[data-marker-symbol="lightbulb"]').attributes('data-marker-color-preview'),
    ).toBe('green')

    await wrapper.find('[data-marker-symbol-color="green"]').trigger('click')
    expect(store.selectedNode?.markers).toEqual([
      { type: 'symbol', color: 'green', value: 'lightbulb' },
    ])
  })

  it('reflects an existing symbol marker in the symbol and color rows', async () => {
    const { store, wrapper } = mountPanel()
    store.toggleMarker(store.doc.root.id, { type: 'symbol', color: 'green', value: 'pin' })

    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-marker-symbol="pin"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-marker-symbol-color="green"]').attributes('aria-pressed')).toBe(
      'true',
    )
  })

  it('toggles a marker variant on click', async () => {
    const { store, wrapper } = mountPanel()
    const redStar = wrapper.find('[data-marker-option="star|red|"]')

    await redStar.trigger('click')
    expect(store.selectedNode?.markers).toEqual([{ type: 'star', color: 'red' }])

    await redStar.trigger('click')
    expect(store.selectedNode?.markers).toBeUndefined()
  })
})
