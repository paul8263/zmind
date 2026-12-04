import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { countSheetStats } from '@/domain/text/count'
import { useDocumentStore } from '@/stores/document'

import CanvasStats from './CanvasStats.vue'

describe('CanvasStats', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('shows the topic and word totals', () => {
    const store = useDocumentStore()
    const stats = countSheetStats(store.doc)

    const wrapper = mount(CanvasStats, { global: { plugins: [pinia] } })

    expect(wrapper.get('[data-stats-topics]').text()).toContain(String(stats.topics))
    expect(wrapper.get('[data-stats-words]').text()).toContain(String(stats.words))
    expect(wrapper.find('[data-stats-selected]').exists()).toBe(false)
  })

  it('adds selection totals for a multi-selection', () => {
    const store = useDocumentStore()
    const ids = store.doc.root.children.slice(0, 2).map((child) => child.id)
    store.selectMany(ids)

    const wrapper = mount(CanvasStats, { global: { plugins: [pinia] } })

    expect(wrapper.find('[data-stats-selected]').exists()).toBe(true)
  })
})
