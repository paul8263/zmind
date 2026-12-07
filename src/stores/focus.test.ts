import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDocumentStore } from './document'
import { useFocusStore } from './focus'

describe('focus store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('builds branch focus from the current selection', () => {
    const docStore = useDocumentStore()
    const focusStore = useFocusStore()
    const branch = docStore.doc.root.children[0]
    docStore.select(branch.id)

    focusStore.enter('branch')

    expect(focusStore.active).toBe(true)
    expect(focusStore.focusIds.has(branch.id)).toBe(true)
    expect(focusStore.focusIds.has(branch.children[0].id)).toBe(true)
    expect(focusStore.layoutSheet.root.id).toBe(docStore.doc.root.id)
  })

  it('keeps focus active when the panel closes', () => {
    const focusStore = useFocusStore()

    focusStore.togglePanel()
    expect(focusStore.active).toBe(true)
    expect(focusStore.panelOpen).toBe(true)

    focusStore.closePanel()
    expect(focusStore.active).toBe(true)
    expect(focusStore.panelOpen).toBe(false)

    focusStore.openPanel()
    expect(focusStore.panelOpen).toBe(true)

    focusStore.exit()
    expect(focusStore.active).toBe(false)
    expect(focusStore.panelOpen).toBe(false)
  })

  it('resets state on exit', () => {
    const focusStore = useFocusStore()
    focusStore.enter('filter')
    focusStore.setDisplay('hide')
    focusStore.togglePriority('1')

    focusStore.exit()

    expect(focusStore.active).toBe(false)
    expect(focusStore.mode).toBe('branch')
    expect(focusStore.display).toBe('dim')
    expect(focusStore.priorities).toEqual([])
  })
})
