// @vitest-environment node

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { createBlankSheet, createWorkbookFromSheet } from '@/domain/model/document'
import type { MindMapTheme } from '@/domain/theme'

import { useThemeStore } from './theme'

const DOCUMENT_THEME: MindMapTheme = {
  id: 'shared-theme',
  name: { zh: '文档版本', en: 'Document version' },
  mode: 'light',
  canvasBg: '#111111',
  rootFill: '#111111',
  rootText: '#ffffff',
  branchText: '#ffffff',
  nodeFill: '#ffffff',
  nodeText: '#111111',
  branchPalette: ['#111111'],
  builtin: false,
}

const APP_THEME: MindMapTheme = {
  ...DOCUMENT_THEME,
  name: { zh: '应用版本', en: 'App version' },
  canvasBg: '#222222',
}

describe('theme store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('prefers document themes over app themes with the same id', () => {
    const store = useThemeStore()
    store.setDocumentThemes([DOCUMENT_THEME])
    store.addCustom(APP_THEME)

    expect(store.byId(DOCUMENT_THEME.id).canvasBg).toBe(DOCUMENT_THEME.canvasBg)
    expect(store.allThemes.filter((theme) => theme.id === DOCUMENT_THEME.id)).toHaveLength(1)
  })

  it('collects the custom themes used by a workbook', () => {
    const store = useThemeStore()
    const workbook = createWorkbookFromSheet(createBlankSheet('Themed'))
    workbook.sheets[0].themeId = DOCUMENT_THEME.id

    store.setDocumentThemes([DOCUMENT_THEME])
    expect(store.collectDocumentThemes(workbook)).toEqual([DOCUMENT_THEME])

    store.addCustom(APP_THEME)
    expect(store.collectDocumentThemes(workbook)).toEqual([DOCUMENT_THEME])
  })
})
