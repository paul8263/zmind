// @vitest-environment node

import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createBlankSheet, createTopic, createWorkbookFromSheet } from '@/domain/model/document'
import * as bridge from '@/lib/fileBridge'

import { useDocumentStore } from './document'
import { useExportStore } from './export'
import { useFileStore } from './file'
import { useFocusStore } from './focus'
import { useToastStore } from './toast'
import { useUiStore } from './ui'

vi.mock('@/lib/fileBridge', () => ({
  isDesktop: vi.fn(() => true),
  openFileDialog: vi.fn(),
  saveFileDialog: vi.fn(),
  readDocumentFile: vi.fn(),
  writeDocumentFile: vi.fn(),
  readImportFile: vi.fn(),
  writeExportFile: vi.fn(),
  exportSvgPdf: vi.fn(),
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
  readImportFile: vi.mocked(bridge.readImportFile),
  writeExportFile: vi.mocked(bridge.writeExportFile),
  exportSvgPdf: vi.mocked(bridge.exportSvgPdf),
  readRecovery: vi.mocked(bridge.readRecovery),
  writeRecovery: vi.mocked(bridge.writeRecovery),
  clearRecovery: vi.mocked(bridge.clearRecovery),
  takePendingOpenFile: vi.mocked(bridge.takePendingOpenFile),
}

function makeDocument() {
  const doc = createBlankSheet('Export demo')
  doc.root.title = 'Root'
  doc.root.children.push(createTopic('Child'))
  return doc
}

function lastToast() {
  const items = useToastStore().items
  return items[items.length - 1]
}

function writtenText(): string {
  const bytes = mocked.writeExportFile.mock.calls[0][1]
  return new TextDecoder().decode(new Uint8Array(bytes))
}

describe('export store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mocked.isDesktop.mockReturnValue(true)
    mocked.openFileDialog.mockResolvedValue(null)
    mocked.saveFileDialog.mockResolvedValue(null)
    mocked.readDocumentFile.mockResolvedValue(new ArrayBuffer(0))
    mocked.writeDocumentFile.mockResolvedValue(undefined)
    mocked.readImportFile.mockResolvedValue('')
    mocked.writeExportFile.mockResolvedValue(undefined)
    mocked.exportSvgPdf.mockResolvedValue(undefined)
    mocked.readRecovery.mockResolvedValue(null)
    mocked.writeRecovery.mockResolvedValue(undefined)
    mocked.clearRecovery.mockResolvedValue(undefined)
    mocked.takePendingOpenFile.mockResolvedValue(null)
  })

  afterEach(() => {
    useExportStore().clearNotice()
    useToastStore().clear()
    useFileStore().stopTracking()
  })

  it('exports Markdown with a zmind extension appended when needed', async () => {
    const fileStore = useFileStore()
    const exportStore = useExportStore()
    fileStore.loadWorkbook(createWorkbookFromSheet(makeDocument()), 'C:/maps/demo.zmind')
    mocked.saveFileDialog.mockResolvedValue('C:/maps/export-demo')

    await exportStore.exportMarkdown()

    expect(mocked.writeExportFile).toHaveBeenCalledWith('C:/maps/export-demo.md', expect.any(Uint8Array))
    expect(writtenText()).toContain('# Root')
    expect(writtenText()).toContain('- Child')
    expect(exportStore.noticeKey).toBeNull()
    expect(lastToast()).toMatchObject({
      kind: 'success',
      titleKey: 'export.toastSuccess',
      detail: 'export-demo.md',
      actions: [
        { type: 'open-path', path: 'C:/maps/export-demo.md' },
        { type: 'reveal-path', path: 'C:/maps/export-demo.md' },
      ],
    })
    expect(exportStore.exporting).toBe(false)
  })

  it('exports a presentation outline', async () => {
    const fileStore = useFileStore()
    const exportStore = useExportStore()
    const uiStore = useUiStore()
    uiStore.setLocale('zh')
    fileStore.loadWorkbook(createWorkbookFromSheet(makeDocument()), 'C:/maps/demo.zmind')
    mocked.saveFileDialog.mockResolvedValue('C:/maps/demo-presentation.md')

    await exportStore.exportPresentationOutline()

    expect(mocked.writeExportFile).toHaveBeenCalledWith(
      'C:/maps/demo-presentation.md',
      expect.any(Uint8Array),
    )
    expect(writtenText()).toContain('# 演示大纲：Root')
    expect(writtenText()).toContain('## 第 2 步 · 第 1 层')
    expect(writtenText()).toContain('  - Child')
    expect(lastToast()).toMatchObject({
      kind: 'success',
      detail: 'demo-presentation.md',
      actions: [
        { type: 'open-path', path: 'C:/maps/demo-presentation.md' },
        { type: 'reveal-path', path: 'C:/maps/demo-presentation.md' },
      ],
    })
  })

  it('exports SVG content', async () => {
    const fileStore = useFileStore()
    const exportStore = useExportStore()
    fileStore.loadWorkbook(createWorkbookFromSheet(makeDocument()), 'C:/maps/demo.zmind')
    mocked.saveFileDialog.mockResolvedValue('C:/maps/export-demo.svg')

    await exportStore.exportSvg()

    expect(mocked.writeExportFile).toHaveBeenCalledWith(
      'C:/maps/export-demo.svg',
      expect.any(Uint8Array),
    )
    expect(writtenText()).toContain('<svg')
    expect(writtenText()).toContain('Root')
  })

  it('imports Markdown through the file store', async () => {
    const docStore = useDocumentStore()
    const exportStore = useExportStore()
    const fileStore = useFileStore()
    fileStore.startTracking()
    mocked.openFileDialog.mockResolvedValue('C:/maps/notes.md')
    mocked.readImportFile.mockResolvedValue('# Imported\n- Child')

    await exportStore.importDocument()

    expect(docStore.doc.title).toBe('Imported')
    expect(docStore.doc.root.children[0].title).toBe('Child')
    expect(docStore.sheets).toHaveLength(2)
    expect(docStore.activeSheetId).toBe(docStore.sheets[1].id)
    expect(fileStore.path).toBeNull()
    expect(fileStore.isDirty).toBe(true)
    expect(exportStore.noticeKey).toBe('import.success')
  })

  it('reports import parse errors', async () => {
    const exportStore = useExportStore()
    mocked.openFileDialog.mockResolvedValue('C:/maps/empty.md')
    mocked.readImportFile.mockResolvedValue('\n\n')

    await exportStore.importDocument()

    expect(exportStore.errorKey).toBe('import.errorParse')
    expect(exportStore.hasError).toBe(true)
  })

  it('reports desktop-only export errors outside Tauri', async () => {
    const exportStore = useExportStore()
    mocked.isDesktop.mockReturnValue(false)

    await exportStore.exportMarkdown()

    expect(exportStore.errorKey).toBe('export.errorDesktopOnly')
  })

  it('exports only focused topics when enabled', () => {
    const docStore = useDocumentStore()
    const focusStore = useFocusStore()
    const exportStore = useExportStore()
    const branch = docStore.doc.root.children[0]
    docStore.select(branch.id)
    focusStore.enter('branch')

    exportStore.scope = 'focus'
    const focused = exportStore.sheetForExport()
    expect(focused.root.children.map((child) => child.id)).toEqual([branch.id])

    exportStore.scope = 'document'
    expect(exportStore.sheetForExport().root.children).toHaveLength(
      docStore.doc.root.children.length,
    )
  })

  it('uses the selected branch as the export root', () => {
    const docStore = useDocumentStore()
    const exportStore = useExportStore()
    const branch = docStore.doc.root.children[0]
    docStore.select(branch.id)

    exportStore.scope = 'branch'
    const sheet = exportStore.sheetForExport()

    expect(sheet.root.id).toBe(branch.id)
    expect(exportStore.renderCurrentSvg().svg).not.toContain('Second')
  })

  it('omits the background for transparent exports', () => {
    const exportStore = useExportStore()
    exportStore.transparent = true

    expect(exportStore.renderCurrentSvg().svg).not.toContain('width="100%" height="100%"')
  })

  it('sends the generated SVG to the Rust PDF converter on desktop', async () => {
    const exportStore = useExportStore()
    mocked.saveFileDialog.mockResolvedValue('C:/out/map.pdf')

    await exportStore.exportPdf()

    expect(mocked.exportSvgPdf).toHaveBeenCalledOnce()
    const [path, svg] = mocked.exportSvgPdf.mock.calls[0]
    expect(path).toBe('C:/out/map.pdf')
    expect(svg).toContain('<svg')
    expect(lastToast()).toMatchObject({
      kind: 'success',
      detail: 'map.pdf',
      actions: [
        { type: 'open-path', path: 'C:/out/map.pdf' },
        { type: 'reveal-path', path: 'C:/out/map.pdf' },
      ],
    })
  })
})
