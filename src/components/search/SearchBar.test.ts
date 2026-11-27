import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDocumentStore } from '@/stores/document'
import { useSearchStore } from '@/stores/search'
import { useUiStore } from '@/stores/ui'

import SearchBar from './SearchBar.vue'

describe('SearchBar', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useUiStore().setLocale('zh')
  })

  it('renders matches and activates the clicked result', async () => {
    const docStore = useDocumentStore()
    const searchStore = useSearchStore()
    const target = docStore.doc.root.children[0]

    searchStore.openFind()
    searchStore.setQuery('快速记录')

    const wrapper = mount(SearchBar)

    expect(wrapper.find('[data-search-input]').exists()).toBe(true)
    expect(wrapper.findAll('[data-search-result]')).toHaveLength(1)

    await wrapper.find('[data-search-result]').trigger('click')

    expect(docStore.selectedNodeId).toBe(target.id)
    expect(wrapper.find('[data-search-result]').attributes('data-active')).toBe('true')

    wrapper.unmount()
  })

  it('closes on Escape from a result button', async () => {
    const searchStore = useSearchStore()
    searchStore.openFind()
    searchStore.setQuery('快速记录')

    const wrapper = mount(SearchBar)
    await wrapper.find('[data-search-result]').trigger('keydown', { key: 'Escape' })

    expect(searchStore.open).toBe(false)
    wrapper.unmount()
  })
})
