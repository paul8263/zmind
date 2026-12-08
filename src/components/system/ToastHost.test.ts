import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { openExportPath, revealExportPath } from '@/lib/fileBridge'
import { useToastStore } from '@/stores/toast'

import ToastHost from './ToastHost.vue'

vi.mock('@/lib/fileBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/fileBridge')>()),
  isDesktop: () => true,
  openExportPath: vi.fn(),
  revealExportPath: vi.fn(),
}))

describe('ToastHost', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.mocked(openExportPath).mockResolvedValue(undefined)
    vi.mocked(revealExportPath).mockResolvedValue(undefined)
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
      actions: [
        { type: 'open-path', labelKey: 'export.toastOpenFile', path: 'C:/out/map.pdf' },
        { type: 'reveal-path', labelKey: 'export.toastShowInFolder', path: 'C:/out/map.pdf' },
      ],
    })
    await flushPromises()

    expect(document.querySelector('[data-toast-kind="success"]')?.textContent).toContain(
      'Export complete',
    )
    expect(document.body.textContent).toContain('map.pdf')

    document.querySelector<HTMLButtonElement>('[data-toast-action-type="open-path"]')?.click()
    await flushPromises()
    expect(openExportPath).toHaveBeenCalledWith('C:/out/map.pdf')

    document.querySelector<HTMLButtonElement>('[data-toast-action-type="reveal-path"]')?.click()
    await flushPromises()
    expect(revealExportPath).toHaveBeenCalledWith('C:/out/map.pdf')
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
      actions: [{ type: 'export-error', labelKey: 'export.toastDetails' }],
      duration: 0,
    })
    await flushPromises()

    document.querySelector<HTMLButtonElement>('[data-toast-action-type="export-error"]')?.click()
    await flushPromises()

    expect(useToastStore().items).toHaveLength(0)
    wrapper.unmount()
  })
})
