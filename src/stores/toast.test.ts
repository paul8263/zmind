import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useToastStore } from './toast'

describe('toast store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })

  afterEach(() => {
    useToastStore().clear()
    vi.useRealTimers()
  })

  it('auto-dismisses success toasts', () => {
    const store = useToastStore()

    store.push({ kind: 'success', titleKey: 'export.toastSuccess', duration: 1000 })
    expect(store.items).toHaveLength(1)

    vi.advanceTimersByTime(1000)
    expect(store.items).toHaveLength(0)
  })

  it('keeps error toasts until dismissed', () => {
    const store = useToastStore()

    const id = store.push({ kind: 'error', titleKey: 'export.errorPng' })
    vi.advanceTimersByTime(60000)
    expect(store.items).toHaveLength(1)

    store.dismiss(id)
    expect(store.items).toHaveLength(0)
  })
})
