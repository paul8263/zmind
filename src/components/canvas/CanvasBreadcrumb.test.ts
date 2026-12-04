import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useDocumentStore } from '@/stores/document'

import CanvasBreadcrumb from './CanvasBreadcrumb.vue'

describe('CanvasBreadcrumb', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('shows the path from the root to the selected topic', () => {
    const store = useDocumentStore()
    const leaf = store.doc.root.children[0].children[0]
    store.select(leaf.id)

    const wrapper = mount(CanvasBreadcrumb, { global: { plugins: [pinia] } })
    const crumbs = wrapper.findAll('[data-breadcrumb-node]')

    expect(crumbs).toHaveLength(3)
    expect(crumbs[0].attributes('data-breadcrumb-node')).toBe(store.doc.root.id)
    expect(crumbs[2].attributes('data-breadcrumb-node')).toBe(leaf.id)
  })

  it('emits the selected ancestor', async () => {
    const store = useDocumentStore()
    const leaf = store.doc.root.children[0].children[0]
    store.select(leaf.id)

    const wrapper = mount(CanvasBreadcrumb, { global: { plugins: [pinia] } })
    await wrapper.findAll('[data-breadcrumb-node]')[0].trigger('click')

    expect(wrapper.emitted('select')?.[0]).toEqual([store.doc.root.id])
  })

  it('hides the path for multi-selection and the root topic', async () => {
    const store = useDocumentStore()
    const wrapper = mount(CanvasBreadcrumb, { global: { plugins: [pinia] } })

    expect(wrapper.find('[data-canvas-breadcrumb]').exists()).toBe(false)

    store.selectMany(store.doc.root.children.slice(0, 2).map((child) => child.id))
    await nextTick()
    expect(wrapper.find('[data-canvas-breadcrumb]').exists()).toBe(false)

    store.select(store.doc.root.children[0].children[0].id)
    await nextTick()
    expect(wrapper.find('[data-canvas-breadcrumb]').exists()).toBe(true)
  })
})
