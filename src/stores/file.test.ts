// @vitest-environment node

import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createBlankSheet, createWorkbookFromSheet } from '@/domain/model/document'
import {
  createWorkbookPackage,
  parseRecoveryPackage,
  parseWorkbookPackage,
} from '@/domain/model/package'
import type { MindMapWorkbook } from '@/domain/model/types'
import type { MindMapTheme } from '@/domain/theme'
import { toArrayBuffer } from '@/lib/bytes'
import * as bridge from '@/lib/fileBridge'

import { useDocumentStore } from './document'
import { useAssetStore } from './assets'
import { useFileStore } from './file'
import { useThemeStore } from './theme'

const CUSTOM_THEME: MindMapTheme = {
  id: 'custom-file',
  name: { zh: '文件主题', en: 'File theme' },
  mode: 'light',
  canvasBg: '#ffffff',
  rootFill: '#111111',
  rootText: '#ffffff',
  branchText: '#ffffff',
  nodeFill: '#ffffff',
  nodeText: '#111111',
  branchPalette: ['#111111', '#222222'],
  builtin: false,
}

vi.mock('@/lib/fileBridge', () => ({
  isDesktop: vi.fn(() => true),
  openFileDialog: vi.fn(),
  saveFileDialog: vi.fn(),
  readDocumentFile: vi.fn(),
  writeDocumentFile: vi.fn(),
  readRecovery: vi.fn(),
  writeRecovery: vi.fn(),
  clearRecovery: vi.fn(),
  takePendingOpenFile: vi.fn(),
  setMenuLocale: vi.fn(),
  setRecentFiles: vi.fn(),
}))

const mocked = {
  isDesktop: vi.mocked(bridge.isDesktop),
  openFileDialog: vi.mocked(bridge.openFileDialog),
  saveFileDialog: vi.mocked(bridge.saveFileDialog),
  readDocumentFile: vi.mocked(bridge.readDocumentFile),
  writeDocumentFile: vi.mocked(bridge.writeDocumentFile),
  readRecovery: vi.mocked(bridge.readRecovery),
  writeRecovery: vi.mocked(bridge.writeRecovery),
  clearRecovery: vi.mocked(bridge.clearRecovery),
  takePendingOpenFile: vi.mocked(bridge.takePendingOpenFile),
  setRecentFiles: vi.mocked(bridge.setRecentFiles),
}

function textBuffer(text: string): ArrayBuffer {
  return toArrayBuffer(new TextEncoder().encode(text))
}

function workbookBuffer(workbook: MindMapWorkbook): ArrayBuffer {
  return toArrayBuffer(createWorkbookPackage(workbook, {}))
}

describe('file store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mocked.isDesktop.mockReturnValue(true)
    mocked.openFileDialog.mockResolvedValue(null)
    mocked.saveFileDialog.mockResolvedValue(null)
    mocked.readDocumentFile.mockResolvedValue(new ArrayBuffer(0))
    mocked.writeDocumentFile.mockResolvedValue(undefined)
    mocked.readRecovery.mockResolvedValue(null)
    mocked.writeRecovery.mockResolvedValue(undefined)
    mocked.clearRecovery.mockResolvedValue(undefined)
    mocked.takePendingOpenFile.mockResolvedValue(null)
  })

  afterEach(() => {
    useFileStore().stopTracking()
  })

  it('loads a document and records it in recent files', () => {
    const fileStore = useFileStore()
    const doc = createBlankSheet('Saved map')

    fileStore.startTracking()
    fileStore.loadWorkbook(createWorkbookFromSheet(doc), 'C:\\maps\\saved.zmind')

    expect(fileStore.path).toBe('C:\\maps\\saved.zmind')
    expect(fileStore.displayName).toBe('saved')
    expect(fileStore.isDirty).toBe(false)
    expect(fileStore.recentFiles[0]).toMatchObject({
      path: 'C:\\maps\\saved.zmind',
      name: 'saved',
    })
  })

  it('tracks dirty state and clears it when undoing back to the saved version', () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()

    fileStore.startTracking()
    docStore.rename(docStore.doc.root.id, 'changed')
    expect(fileStore.isDirty).toBe(true)

    docStore.undo()
    expect(fileStore.isDirty).toBe(false)
  })

  it('saves to the current path and clears recovery data', async () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const doc = createBlankSheet('Saved map')

    fileStore.loadWorkbook(createWorkbookFromSheet(doc), 'C:\\maps\\saved.zmind')
    fileStore.startTracking()
    mocked.clearRecovery.mockClear()
    docStore.rename(doc.root.id, 'changed')

    await expect(fileStore.save()).resolves.toBe(true)

    const bytes = mocked.writeDocumentFile.mock.calls[0][1] as Uint8Array
    expect(parseWorkbookPackage(bytes)?.workbook.sheets[0].root.title).toBe('changed')
    expect(fileStore.isDirty).toBe(false)
    expect(mocked.clearRecovery).toHaveBeenCalled()
  })

  it('saves custom themes used by the document', async () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const themeStore = useThemeStore()
    const doc = createBlankSheet('Themed map')

    themeStore.addCustom(CUSTOM_THEME)
    fileStore.loadWorkbook(createWorkbookFromSheet(doc), 'C:\\maps\\themed.zmind')
    fileStore.startTracking()
    docStore.setTheme(CUSTOM_THEME.id)

    await expect(fileStore.save()).resolves.toBe(true)

    const bytes = mocked.writeDocumentFile.mock.calls[0][1] as Uint8Array
    const parsed = parseWorkbookPackage(bytes)
    expect(parsed?.themes).toEqual([CUSTOM_THEME])
    expect(themeStore.documentThemes).toEqual([CUSTOM_THEME])
    expect(fileStore.isDirty).toBe(false)
  })

  it('loads document theme snapshots from a package', async () => {
    const fileStore = useFileStore()
    const themeStore = useThemeStore()
    const workbook = createWorkbookFromSheet(createBlankSheet('Themed map'))
    workbook.sheets[0].themeId = CUSTOM_THEME.id
    mocked.readDocumentFile.mockResolvedValueOnce(
      toArrayBuffer(createWorkbookPackage(workbook, {}, [CUSTOM_THEME])),
    )

    fileStore.startTracking()
    await expect(fileStore.openPathNow('C:\\maps\\themed.zmind')).resolves.toBe(true)

    expect(themeStore.documentThemes).toEqual([CUSTOM_THEME])
    expect(themeStore.byId(CUSTOM_THEME.id).canvasBg).toBe(CUSTOM_THEME.canvasBg)
    expect(fileStore.isDirty).toBe(false)
  })

  it('marks the document dirty when a document theme changes', () => {
    const fileStore = useFileStore()
    const themeStore = useThemeStore()
    const workbook = createWorkbookFromSheet(createBlankSheet('Themed map'))
    workbook.sheets[0].themeId = CUSTOM_THEME.id

    fileStore.loadWorkbook(workbook, 'C:\\maps\\themed.zmind', [CUSTOM_THEME])
    fileStore.startTracking()
    expect(fileStore.isDirty).toBe(false)

    themeStore.addDocumentTheme({ ...CUSTOM_THEME, canvasBg: '#000000' })
    expect(fileStore.isDirty).toBe(true)
  })

  it('saves as with a zmind extension when no path exists', async () => {
    const fileStore = useFileStore()
    const doc = createBlankSheet('New map')

    fileStore.loadWorkbook(createWorkbookFromSheet(doc), null)
    mocked.saveFileDialog.mockResolvedValue('C:\\maps\\new-map')

    await expect(fileStore.save()).resolves.toBe(true)

    expect(mocked.writeDocumentFile).toHaveBeenCalledWith(
      'C:\\maps\\new-map.zmind',
      expect.any(Uint8Array),
    )
    expect(fileStore.path).toBe('C:\\maps\\new-map.zmind')
  })

  it('opens a valid document and rejects invalid JSON', async () => {
    const fileStore = useFileStore()
    const doc = createBlankSheet('Loaded map')

    mocked.readDocumentFile.mockResolvedValueOnce(workbookBuffer(createWorkbookFromSheet(doc)))
    await expect(fileStore.openPathNow('C:\\maps\\loaded.zmind')).resolves.toBe(true)
    expect(fileStore.displayName).toBe('loaded')
    expect(fileStore.recentFiles[0]?.name).toBe('loaded')

    mocked.readDocumentFile.mockResolvedValueOnce(textBuffer('not json'))
    await expect(fileStore.openPathNow('C:\\maps\\bad.zmind')).resolves.toBe(false)
    expect(fileStore.errorKey).toBe('file.errorInvalid')
    expect(fileStore.errorDetail).toContain('not valid JSON')
  })

  it('guards unsaved changes before creating a new document', () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()

    fileStore.startTracking()
    docStore.rename(docStore.doc.root.id, 'changed')
    fileStore.requestNew()

    expect(fileStore.unsavedOpen).toBe(true)
    expect(fileStore.pendingAction).toBe('new')

    fileStore.discardAndContinue()

    expect(fileStore.unsavedOpen).toBe(false)
    expect(fileStore.isDirty).toBe(false)
    expect(docStore.workbook.title).toBe('未命名脑图')
  })

  it('guards unsaved changes before loading a workbook', () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const imported = createWorkbookFromSheet(createBlankSheet('Imported map'))

    fileStore.startTracking()
    docStore.rename(docStore.doc.root.id, 'changed')
    fileStore.requestLoadWorkbook(imported)

    expect(fileStore.unsavedOpen).toBe(true)
    expect(fileStore.pendingAction).toBe('replace-workbook')
    expect(fileStore.pendingName).toBe('Imported map')

    fileStore.discardAndContinue()

    expect(docStore.workbook.title).toBe('Imported map')
    expect(fileStore.path).toBeNull()
    expect(fileStore.isDirty).toBe(true)
    expect(fileStore.unsavedOpen).toBe(false)
  })

  it('loads a workbook directly when the current document is clean', () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const imported = createWorkbookFromSheet(createBlankSheet('Imported map'))

    fileStore.startTracking()
    fileStore.requestLoadWorkbook(imported)

    expect(fileStore.unsavedOpen).toBe(false)
    expect(docStore.workbook.title).toBe('Imported map')
    expect(fileStore.path).toBeNull()
    expect(fileStore.isDirty).toBe(true)
  })

  it('offers and restores a recovery snapshot', async () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const recovered = createBlankSheet('Recovered map')
    const savedAt = new Date().toISOString()

    fileStore.startTracking()
    mocked.readRecovery.mockResolvedValueOnce(
      JSON.stringify({
        path: 'C:\\maps\\recovered.zmind',
        savedAt,
        workbook: createWorkbookFromSheet(recovered),
      }),
    )

    await fileStore.initialize()

    expect(fileStore.recoveryOpen).toBe(true)
    expect(fileStore.recoveryName).toBe('recovered')
    expect(fileStore.recoveryTime).not.toBe('')

    fileStore.restoreRecovery()

    expect(docStore.doc.title).toBe('Recovered map')
    expect(fileStore.path).toBe('C:\\maps\\recovered.zmind')
    expect(fileStore.isDirty).toBe(true)
    expect(fileStore.recoveryOpen).toBe(false)
  })

  it('migrates a legacy version 1 recovery snapshot', async () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const sheet = createBlankSheet('Legacy recovered')

    fileStore.startTracking()
    mocked.readRecovery.mockResolvedValueOnce(
      JSON.stringify({
        path: null,
        savedAt: new Date().toISOString(),
        document: { schemaVersion: 1, ...sheet },
      }),
    )

    await fileStore.initialize()
    expect(fileStore.recoveryOpen).toBe(true)

    fileStore.restoreRecovery()

    expect(docStore.sheets).toHaveLength(1)
    expect(docStore.doc.title).toBe('Legacy recovered')
  })

  it('writes a recovery snapshot for unsaved edits', async () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const themeStore = useThemeStore()

    fileStore.startTracking()
    themeStore.addCustom(CUSTOM_THEME)
    docStore.setTheme(CUSTOM_THEME.id)
    docStore.rename(docStore.doc.root.id, 'changed')
    await fileStore.writeRecoverySnapshot()

    expect(mocked.writeRecovery).toHaveBeenCalledTimes(1)
    const payload = parseRecoveryPackage(mocked.writeRecovery.mock.calls[0][0] as Uint8Array)
    expect(payload?.workbook.sheets[0].root.title).toBe('changed')
    expect(payload?.themes).toEqual([CUSTOM_THEME])
    expect(typeof payload?.recovery.savedAt).toBe('string')
  })

  it('migrates a version 1 file when opening it', async () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const sheet = createBlankSheet('Legacy map')

    mocked.readDocumentFile.mockResolvedValueOnce(
      textBuffer(JSON.stringify({ schemaVersion: 1, ...sheet })),
    )

    await expect(fileStore.openPathNow('C:\\maps\\legacy.zmind')).resolves.toBe(true)

    expect(docStore.sheets).toHaveLength(1)
    expect(docStore.workbook.title).toBe('Legacy map')
    expect(docStore.doc).toEqual(sheet)
  })

  it('saves every sheet in the workbook', async () => {
    const fileStore = useFileStore()
    const workbook = createWorkbookFromSheet(createBlankSheet('First'))
    workbook.sheets.push(createBlankSheet('Second'))

    fileStore.loadWorkbook(workbook, 'C:\\maps\\multi.zmind')

    await expect(fileStore.save()).resolves.toBe(true)

    const written = parseWorkbookPackage(
      mocked.writeDocumentFile.mock.calls[0][1] as Uint8Array,
    )?.workbook
    expect(written?.schemaVersion).toBe(4)
    expect(written?.sheets).toHaveLength(2)
    expect(written?.sheets[1].title).toBe('Second')
  })

  it('does not mark the workbook dirty when only switching sheets', () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const workbook = createWorkbookFromSheet(createBlankSheet('First'))
    workbook.sheets.push(createBlankSheet('Second'))

    fileStore.loadWorkbook(workbook, 'C:\\maps\\multi.zmind')
    fileStore.startTracking()

    docStore.switchSheet(docStore.sheets[1].id)

    expect(fileStore.isDirty).toBe(false)
  })

  it('opens a legacy single-sheet file and migrates it', async () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()
    const legacy = { schemaVersion: 1, ...createBlankSheet('Legacy map') }

    mocked.readDocumentFile.mockResolvedValueOnce(textBuffer(JSON.stringify(legacy)))
    await expect(fileStore.openPathNow('C:\\maps\\legacy.zmind')).resolves.toBe(true)

    expect(docStore.workbook.schemaVersion).toBe(4)
    expect(docStore.sheets).toHaveLength(1)
    expect(docStore.doc.title).toBe('Legacy map')
  })

  it('saves every sheet and the active sheet id', async () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()

    fileStore.loadWorkbook(
      createWorkbookFromSheet(createBlankSheet('Project')),
      'C:\\maps\\project.zmind',
    )
    const secondId = docStore.addSheet()
    docStore.renameSheet(secondId, 'Plan')
    mocked.writeDocumentFile.mockClear()

    await expect(fileStore.save()).resolves.toBe(true)

    const contents = parseWorkbookPackage(
      mocked.writeDocumentFile.mock.calls[0][1] as Uint8Array,
    )?.workbook
    expect(contents?.schemaVersion).toBe(4)
    expect(contents?.sheets).toHaveLength(2)
    expect(contents?.sheets[1].title).toBe('Plan')
    expect(contents?.activeSheetId).toBe(secondId)
  })

  it('does not mark the file dirty when switching sheets', () => {
    const fileStore = useFileStore()
    const docStore = useDocumentStore()

    fileStore.loadWorkbook(createWorkbookFromSheet(createBlankSheet('Project')), null)
    fileStore.startTracking()
    docStore.addSheet()
    expect(fileStore.isDirty).toBe(true)

    fileStore.markClean()
    expect(fileStore.isDirty).toBe(false)

    docStore.switchSheet(docStore.sheets[0].id)
    expect(fileStore.isDirty).toBe(false)
  })

  it('keeps recent files unique and capped', () => {
    const fileStore = useFileStore()

    for (let index = 0; index < 10; index += 1) {
      fileStore.addRecent(`C:\\maps\\${index}.zmind`)
    }
    expect(fileStore.recentFiles).toHaveLength(8)

    fileStore.addRecent('C:\\maps\\5.zmind')
    expect(fileStore.recentFiles).toHaveLength(8)
    expect(fileStore.recentFiles[0]?.name).toBe('5')
  })

  it('saves and restores image assets through the document package', async () => {
    const fileStore = useFileStore()
    const assets = useAssetStore()
    const src = await assets.add(new Uint8Array([1, 2, 3]), 'image/png')
    const workbook = createWorkbookFromSheet(createBlankSheet('Image map'))
    workbook.sheets[0].root.image = { src, width: 10, height: 10 }

    fileStore.loadWorkbook(workbook, 'C:\\maps\\image.zmind')
    await expect(fileStore.save()).resolves.toBe(true)

    const bytes = mocked.writeDocumentFile.mock.calls[0][1] as Uint8Array
    const saved = parseWorkbookPackage(bytes)
    expect(saved?.workbook.sheets[0].root.image?.src).toBe(src)
    expect(Array.from(saved?.assets[src] ?? [])).toEqual([1, 2, 3])

    assets.clear()
    mocked.readDocumentFile.mockResolvedValueOnce(toArrayBuffer(bytes))
    await expect(fileStore.openPathNow('C:\\maps\\image.zmind')).resolves.toBe(true)
    expect(assets.resolve(src)).not.toBe('')
  })
})
