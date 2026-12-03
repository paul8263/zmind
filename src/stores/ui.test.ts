// @vitest-environment node

import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { registerInspectorTabGuard, useUiStore } from './ui'

describe('ui store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    registerInspectorTabGuard(null)
  })

  it('toggles dark mode and locale', () => {
    const store = useUiStore()

    store.toggleDark()
    expect(store.darkMode).toBe(true)
    store.toggleDark()
    expect(store.darkMode).toBe(false)

    expect(store.locale).toBe('zh')
    store.toggleLocale()
    expect(store.locale).toBe('en')
    store.setLocale('zh')
    expect(store.locale).toBe('zh')
  })

  it('clamps the outline panel width', () => {
    const store = useUiStore()

    expect(store.outlineWidth).toBe(256)

    store.setOutlineWidth(120)
    expect(store.outlineWidth).toBe(200)

    store.setOutlineWidth(900)
    expect(store.outlineWidth).toBe(560)

    store.setOutlineWidth(321.4)
    expect(store.outlineWidth).toBe(321)
  })

  it('toggles side panels and switches inspector tabs', () => {
    const store = useUiStore()
    const outline = store.outlineOpen
    const inspector = store.inspectorOpen

    store.toggleOutline()
    store.toggleInspector()
    expect(store.outlineOpen).toBe(!outline)
    expect(store.inspectorOpen).toBe(!inspector)

    store.setInspectorTab('theme')
    expect(store.inspectorTab).toBe('theme')
  })

  it('defers tab and panel changes while a leave guard is registered', () => {
    const store = useUiStore()
    const pending: { apply: (() => void) | null } = { apply: null }
    registerInspectorTabGuard((callback) => {
      pending.apply = callback
    })

    store.setInspectorTab('content')
    expect(store.inspectorTab).toBe('style')

    pending.apply?.()
    expect(store.inspectorTab).toBe('content')

    store.setInspectorTab('theme')
    pending.apply = null
    registerInspectorTabGuard((callback) => {
      pending.apply = callback
    })
    store.toggleInspector()
    expect(store.inspectorOpen).toBe(true)

    ;(pending.apply as (() => void) | null)?.()
    expect(store.inspectorOpen).toBe(false)
  })
})
