import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { openExportPath } from '@/lib/fileBridge'
import { useToastStore } from '@/stores/toast'

import ToastHost from './ToastHost.vue'

vi.mock('@/lib/fileBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/fileBridge')>()),
  isDesktop: () => true,
  openExportPath: vi.fn(),
}))

describe('ToastHost', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.mocked(openExportPath).mockResolvedValue(undefined)
  })

  afterEach(() => {
    useToastStore().clear()
    document.body.innerHTML = ''
  })

  it('shows a success toast and opens the exported file', async () => {
    const wrapper = mount(ToastHost, {
      attachTo: document.body,
      global: { plugins: [pinia] },
    })
    useToastStore().push({
      kind: 'success',
      titleKey: 'export.toastSuccess',
      detail: 'map.pdf',
      action: { type: 'open-path', labelKey: 'export.toastOpenFile', path: 'C:/out/map.pdf' },
    })
    await flushPromises()

    expect(document.querySelector('[data-toast-kind="success"]')?.textContent).toContain(
      'Export complete',
    )
    expect(document.body.textContent).toContain('map.pdf')

    document.querySelector<HTMLButtonElement>('[data-toast-action]')?.click()
    await flushPromises()

    expect(openExportPath).toHaveBeenCalledWith('C:/out/map.pdf')
    wrapper.unmount()
  })

  it('opens export error details from an error toast', async () => {
    const wrapper = mount(ToastHost, {
      attachTo: document.body,
      global: { plugins: [pinia] },
    })
    useToastStore().push({
      kind: 'error',
      titleKey: 'export.errorPng',
      action: { type: 'export-error', labelKey: 'export.toastDetails' },
      duration: 0,
    })
    await flushPromises()

    document.querySelector<HTMLButtonElement>('[data-toast-action]')?.click()
    await flushPromises()

    expect(useToastStore().items).toHaveLength(0)
    wrapper.unmount()
  })
})
