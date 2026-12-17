import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useFileStore } from '@/stores/file'
import { useUiStore } from '@/stores/ui'

import FileDialogs from './FileDialogs.vue'

describe('FileDialogs unsaved prompt', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    localStorage.clear()
    pinia = createPinia()
    setActivePinia(pinia)
    useUiStore().locale = 'zh'
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('explains that closing saves or discards the whole workbook', async () => {
    const fileStore = useFileStore()
    fileStore.dirty = true
    fileStore.requestExit()

    const wrapper = mount(FileDialogs, {
      attachTo: document.body,
      global: { plugins: [pinia] },
    })
    await nextTick()

    expect(document.querySelector('[data-unsaved-dialog]')?.textContent).toContain(
      '关闭前保存工作簿？',
    )
    expect(document.querySelector('[data-unsaved-workbook-hint]')?.textContent).toContain(
      '整个工作簿',
    )
    expect(document.querySelector('[data-unsaved-workbook-hint]')?.textContent).toContain(
      '所有画布',
    )
    expect(document.querySelector('[data-discard-changes]')?.textContent).toContain(
      '放弃修改并关闭',
    )
    expect(document.querySelector('[data-save-changes]')?.textContent).toContain(
      '保存工作簿并关闭',
    )

    wrapper.unmount()
  })

  it('uses continue actions when another document action is pending', async () => {
    const fileStore = useFileStore()
    fileStore.dirty = true
    fileStore.requestNew()

    const wrapper = mount(FileDialogs, {
      attachTo: document.body,
      global: { plugins: [pinia] },
    })
    await nextTick()

    expect(document.querySelector('[data-unsaved-dialog]')?.textContent).toContain(
      '继续前保存工作簿？',
    )
    expect(document.querySelector('[data-discard-changes]')?.textContent).toContain(
      '放弃修改并继续',
    )
    expect(document.querySelector('[data-save-changes]')?.textContent).toContain('保存并继续')

    wrapper.unmount()
  })
})
