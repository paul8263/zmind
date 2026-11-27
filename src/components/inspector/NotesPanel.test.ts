import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { findNode } from '@/domain/model/tree'
import { useDocumentStore } from '@/stores/document'
import { useUiStore } from '@/stores/ui'

import NotesPanel from './NotesPanel.vue'

describe('NotesPanel', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useUiStore().setLocale('zh')
  })

  it('commits notes on blur and renders the note indicator data', async () => {
    const docStore = useDocumentStore()
    const target = docStore.doc.root.children[0]
    docStore.select(target.id)

    const wrapper = mount(NotesPanel)
    const textarea = wrapper.find('[data-notes-input]')

    await textarea.setValue('hello notes')
    await textarea.trigger('blur')

    expect(findNode(docStore.doc.root, target.id)?.notes).toBe('hello notes')
    wrapper.unmount()
  })

  it('normalizes and stores an external hyperlink', async () => {
    const docStore = useDocumentStore()
    const target = docStore.doc.root.children[0]
    docStore.select(target.id)

    const wrapper = mount(NotesPanel)
    const input = wrapper.find('[data-notes-link-input]')

    await input.setValue('example.com')
    await input.trigger('blur')

    expect(findNode(docStore.doc.root, target.id)?.hyperlink).toBe('https://example.com')
    wrapper.unmount()
  })

  it('rejects unsafe hyperlink protocols', async () => {
    const docStore = useDocumentStore()
    const target = docStore.doc.root.children[0]
    docStore.select(target.id)

    const wrapper = mount(NotesPanel)
    const input = wrapper.find('[data-notes-link-input]')

    await input.setValue('javascript:alert(1)')
    await input.trigger('blur')

    expect(findNode(docStore.doc.root, target.id)?.hyperlink).toBeUndefined()
    expect(wrapper.find('[data-notes-error]').text()).toBe('不支持该链接协议')
    wrapper.unmount()
  })

  it('commits a link to the edited node when the selection changes before blur', async () => {
    const docStore = useDocumentStore()
    const first = docStore.doc.root.children[0]
    const second = docStore.doc.root.children[1]
    docStore.select(first.id)

    const wrapper = mount(NotesPanel)
    const input = wrapper.find('[data-notes-link-input]')

    await input.setValue('example.com')
    docStore.select(second.id)
    await input.trigger('blur')
    await nextTick()

    expect(findNode(docStore.doc.root, first.id)?.hyperlink).toBe('https://example.com')
    expect(findNode(docStore.doc.root, second.id)?.hyperlink).toBeUndefined()
    wrapper.unmount()
  })
})
