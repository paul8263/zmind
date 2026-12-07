import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic, createWorkbookFromSheet } from '@/domain/model/document'
import { useDocumentStore } from '@/stores/document'
import { usePresentationStore } from '@/stores/presentation'

import PresentationHud from './PresentationHud.vue'

function query<T extends Element>(selector: string): T {
  const element = document.body.querySelector<T>(selector)
  if (!element) throw new Error(`Missing ${selector}`)
  return element
}

describe('PresentationHud', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })

  it('advances, toggles the laser and exits', async () => {
    const docStore = useDocumentStore()
    const sheet = createBlankSheet('Demo', 'Root')
    sheet.root.children.push(createTopic('A'))
    docStore.loadWorkbook(createWorkbookFromSheet(sheet))
    const store = usePresentationStore()
    await store.start()

    const wrapper = mount(PresentationHud, { attachTo: document.body })

    query<HTMLButtonElement>('[data-presentation-next]').click()
    await nextTick()
    expect(store.stepIndex).toBe(1)

    query<HTMLButtonElement>('[data-presentation-laser]').click()
    await nextTick()
    expect(store.laserActive).toBe(true)

    query<HTMLButtonElement>('[data-presentation-keep-expanded]').click()
    await nextTick()
    expect(store.keepExpanded).toBe(true)

    query<HTMLButtonElement>('[data-presentation-exit]').click()
    await nextTick()
    expect(store.active).toBe(false)

    wrapper.unmount()
  })
})
