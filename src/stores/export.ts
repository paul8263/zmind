import { defineStore } from 'pinia'

import { documentToMarkdown } from '@/domain/export/markdown'
import { resolveExportTheme, type ExportScope, type ExportThemeMode } from '@/domain/export/options'
import { ExportTooLargeError, svgToPngBlob } from '@/domain/export/raster'
import { buildBranchSheet, collectSubtreeIds, scopeBounds } from '@/domain/export/scope'
import { renderDocumentSvg } from '@/domain/export/svg'
import { layoutDocument, type LayoutResult, type Rect } from '@/domain/layout/logical'
import { parseMarkdown } from '@/domain/import/markdown'
import { parseOpml } from '@/domain/import/opml'
import { markerLabel } from '@/domain/markers/labels'
import type { MindMapSheet } from '@/domain/model/types'
import { presentationOutlineToMarkdown } from '@/domain/presentation/outline'
import type { PresentationStep } from '@/domain/presentation/script'
import { translate } from '@/i18n'
import type { MessageKey } from '@/i18n/messages'
import {
  exportSvgPdf,
  isDesktop,
  openFileDialog,
  readImportFile,
  saveFileDialog,
  writeExportFile,
} from '@/lib/fileBridge'

import { useAssetStore } from './assets'
import { useDocumentStore } from './document'
import { useFileStore } from './file'
import { useFocusStore } from './focus'
import { usePresentationStore } from './presentation'
import { useThemeStore } from './theme'
import { useToastStore } from './toast'
import { useUiStore } from './ui'

let noticeTimer: ReturnType<typeof setTimeout> | undefined

function clearNoticeTimer() {
  if (noticeTimer) {
    clearTimeout(noticeTimer)
    noticeTimer = undefined
  }
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 16))
}

function safeExportTitle(title: string): string {
  const cleaned = title.replace(/[\\/:*?"<>|]/g, '_').trim()
  return cleaned || 'Untitled'
}

function ensureExtension(path: string, extension: string): string {
  const suffix = `.${extension}`
  return path.toLowerCase().endsWith(suffix) ? path : `${path}${suffix}`
}

function fileExtension(path: string): string {
  return path.split('.').pop()?.toLowerCase() ?? ''
}

export const useExportStore = defineStore('export', {
  state: () => ({
    exporting: false,
    progress: 0,
    progressKey: 'export.generating' as MessageKey,
    errorKey: null as MessageKey | null,
    errorDetail: '',
    errorOpen: false,
    noticeKey: null as MessageKey | null,
    noticeDetail: '',
    themeMode: 'current' as ExportThemeMode,
    transparent: false,
    scope: 'document' as ExportScope,
  }),
  getters: {
    hasError: (state) => Boolean(state.errorKey),
    hasNotice: (state) => Boolean(state.noticeKey),
  },
  actions: {
    effectiveScope(): ExportScope {
      if (this.scope === 'focus' && !useFocusStore().active) return 'document'
      if (this.scope === 'branch' && !useDocumentStore().selectedNodeId) return 'document'
      return this.scope
    },
    sheetForExport() {
      const docStore = useDocumentStore()
      const scope = this.effectiveScope()
      if (scope === 'focus') return useFocusStore().exportSheet
      if (scope === 'branch' && docStore.selectedNodeId) {
        return buildBranchSheet(docStore.doc, docStore.selectedNodeId) ?? docStore.doc
      }
      return docStore.doc
    },
    renderCurrentSvg() {
      const docStore = useDocumentStore()
      const themeStore = useThemeStore()
      const theme = resolveExportTheme(themeStore.byId(docStore.doc.themeId), this.themeMode)
      const scope = this.effectiveScope()
      let sheet = docStore.doc
      let svgScope: { nodeIds: ReadonlySet<string>; bounds: Rect } | undefined
      let branchLayout: LayoutResult | undefined

      if (scope === 'focus') {
        sheet = useFocusStore().exportSheet
      } else if (scope === 'branch' && docStore.selectedNodeId) {
        const nodeIds = collectSubtreeIds(docStore.doc.root, docStore.selectedNodeId)
        if (nodeIds) {
          const layout = layoutDocument(docStore.doc, theme)
          const bounds = scopeBounds(layout, nodeIds)
          if (bounds) {
            svgScope = { nodeIds, bounds }
            branchLayout = layout
          }
        }
      }

      return renderDocumentSvg(sheet, theme, {
        untitledTitle: translate(useUiStore().locale, 'topic.untitled'),
        resolveImage: (src) => useAssetStore().dataUrl(src),
        background: this.transparent ? 'transparent' : 'theme',
        layout: branchLayout,
        scope: svgScope ?? undefined,
      })
    },
    async choosePath(
      formatKey: MessageKey,
      extension: string,
      filterKey: MessageKey,
      suffix?: string,
    ): Promise<string | null> {
      const locale = useUiStore().locale
      const format = translate(locale, formatKey)
      const scope = this.effectiveScope()
      const scopeSuffix =
        scope === 'focus'
          ? `-${translate(locale, 'focus.suffix')}`
          : scope === 'branch'
            ? `-${translate(locale, 'export.branchSuffix')}`
            : ''
      const defaultSuffix = suffix ?? scopeSuffix
      return saveFileDialog({
        title: translate(locale, 'export.saveTitle', { format }),
        filterName: translate(locale, filterKey),
        extensions: [extension],
        defaultPath: `${safeExportTitle(useFileStore().displayName)}${defaultSuffix}.${extension}`,
      })
    },
    async exportPng(scale: 1 | 2 | 3) {
      if (!isDesktop()) {
        this.notifyExportError('export.errorDesktopOnly')
        return
      }

      const path = await this.choosePath('export.png', 'png', 'export.filterPng')
      if (!path) return
      const finalPath = ensureExtension(path, 'png')

      this.exporting = true
      this.progress = 5
      this.progressKey = 'export.generating'
      await yieldToUi()

      try {
        const rendered = this.renderCurrentSvg()
        this.progress = 25
        await yieldToUi()

        const blob = await svgToPngBlob(rendered, scale)
        this.progress = 70
        this.progressKey = 'export.saving'
        await yieldToUi()

        const bytes = new Uint8Array(await blob.arrayBuffer())
        await writeExportFile(finalPath, bytes)
        this.progress = 100
        this.notifyExportSuccess(finalPath)
      } catch (error) {
        if (error instanceof ExportTooLargeError) {
          this.notifyExportError('export.errorTooLarge')
        } else {
          this.notifyExportError('export.errorPng', error)
        }
      } finally {
        this.exporting = false
        this.progress = 0
      }
    },
    async exportSvg() {
      if (!isDesktop()) {
        this.notifyExportError('export.errorDesktopOnly')
        return
      }

      const path = await this.choosePath('export.svg', 'svg', 'export.filterSvg')
      if (!path) return
      const finalPath = ensureExtension(path, 'svg')

      this.exporting = true
      this.progress = 10
      this.progressKey = 'export.generating'
      await yieldToUi()

      try {
        const rendered = this.renderCurrentSvg()
        this.progress = 60
        this.progressKey = 'export.saving'
        await yieldToUi()

        const bytes = new TextEncoder().encode(rendered.svg)
        await writeExportFile(finalPath, bytes)
        this.progress = 100
        this.notifyExportSuccess(finalPath)
      } catch (error) {
        this.notifyExportError('export.errorSvg', error)
      } finally {
        this.exporting = false
        this.progress = 0
      }
    },
    async exportMarkdown() {
      if (!isDesktop()) {
        this.notifyExportError('export.errorDesktopOnly')
        return
      }

      const path = await this.choosePath('export.markdown', 'md', 'export.filterMarkdown')
      if (!path) return
      const finalPath = ensureExtension(path, 'md')

      this.exporting = true
      this.progress = 10
      this.progressKey = 'export.saving'
      await yieldToUi()

      try {
        const locale = useUiStore().locale
        const markdown = documentToMarkdown(
          this.sheetForExport(),
          translate(locale, 'topic.untitled'),
          (marker) => markerLabel(marker, (key, params) => translate(locale, key, params)),
        )
        const bytes = new TextEncoder().encode(markdown)
        await writeExportFile(finalPath, bytes)
        this.progress = 100
        this.notifyExportSuccess(finalPath)
      } catch (error) {
        this.notifyExportError('export.errorMarkdown', error)
      } finally {
        this.exporting = false
        this.progress = 0
      }
    },
    async exportPresentationOutline(steps?: PresentationStep[]) {
      if (!isDesktop()) {
        this.notifyExportError('export.errorDesktopOnly')
        return
      }

      const path = await this.choosePath(
        'export.presentationOutline',
        'md',
        'export.filterMarkdown',
        '-presentation',
      )
      if (!path) return
      const finalPath = ensureExtension(path, 'md')

      this.exporting = true
      this.progress = 10
      this.progressKey = 'export.saving'
      await yieldToUi()

      try {
        const locale = useUiStore().locale
        const sheet = useDocumentStore().doc
        const presentationStore = usePresentationStore()
        const outlineSteps = steps ?? presentationStore.exportSteps
        const markdown = presentationOutlineToMarkdown(sheet, outlineSteps, {
          fallbackTitle: translate(locale, 'topic.untitled'),
          markerText: (marker) =>
            markerLabel(marker, (key, params) => translate(locale, key, params)),
          labels: {
            title: (title) => translate(locale, 'presentation.outlineTitle', { title }),
            meta: (count) => translate(locale, 'presentation.outlineMeta', { count }),
            step: (index, depth) => translate(locale, 'presentation.outlineStep', { index, depth }),
            stepRoot: (index) => translate(locale, 'presentation.outlineStepRoot', { index }),
            expand: (title) => translate(locale, 'presentation.outlineExpand', { title }),
            focus: (title) => translate(locale, 'presentation.outlineFocus', { title }),
            path: (path) => translate(locale, 'presentation.outlinePath', { path }),
            revealed: translate(locale, 'presentation.outlineRevealed'),
            notes: translate(locale, 'presentation.outlineNotes'),
            expandedNotes: translate(locale, 'presentation.outlineExpandedNotes'),
          },
        })
        const bytes = new TextEncoder().encode(markdown)
        await writeExportFile(finalPath, bytes)
        this.progress = 100
        this.notifyExportSuccess(finalPath)
      } catch (error) {
        this.notifyExportError('export.errorMarkdown', error)
      } finally {
        this.exporting = false
        this.progress = 0
      }
    },
    async exportPdf() {
      const desktop = isDesktop()
      let path: string | null = null

      if (desktop) {
        path = await this.choosePath('export.pdf', 'pdf', 'export.filterPdf')
        if (!path) return
        path = ensureExtension(path, 'pdf')
      }

      this.exporting = true
      this.progress = 10
      this.progressKey = 'export.generating'
      await yieldToUi()

      try {
        const rendered = this.renderCurrentSvg()
        this.progress = 50
        this.progressKey = desktop ? 'export.generating' : 'export.printing'
        await yieldToUi()

        if (desktop && path) {
          await exportSvgPdf(path, rendered.svg)
          this.progress = 100
          this.notifyExportSuccess(path)
        } else {
          const root = document.createElement('div')
          root.className = 'export-print-root'
          root.innerHTML = rendered.svg
          document.body.appendChild(root)

          const cleanup = () => {
            root.remove()
            window.removeEventListener('afterprint', cleanup)
          }
          window.addEventListener('afterprint', cleanup, { once: true })
          await yieldToUi()
          window.print()
          this.progress = 100
          this.setNotice('export.pdfHint')
          setTimeout(cleanup, 60000)
        }
      } catch (error) {
        this.notifyExportError('export.errorPdf', error)
      } finally {
        this.exporting = false
        this.progress = 0
      }
    },
    async importDocument() {
      if (!isDesktop()) {
        this.setError('import.errorDesktopOnly')
        return
      }

      const locale = useUiStore().locale
      let path: string | null
      try {
        path = await openFileDialog({
          title: translate(locale, 'import.openTitle'),
          filterName: translate(locale, 'import.filterName'),
          extensions: ['md', 'markdown', 'opml'],
        })
      } catch (error) {
        this.setError('import.errorRead', error)
        return
      }
      if (!path) return

      const extension = fileExtension(path)
      if (!['md', 'markdown', 'opml'].includes(extension)) {
        this.setError('import.errorUnsupported')
        return
      }

      let text: string
      try {
        text = await readImportFile(path)
      } catch (error) {
        this.setError('import.errorRead', error)
        return
      }

      let sheet: MindMapSheet
      try {
        const fallback = translate(locale, 'file.untitled')
        sheet = extension === 'opml' ? parseOpml(text, fallback) : parseMarkdown(text, fallback)
      } catch (error) {
        this.setError('import.errorParse', error)
        return
      }

      useDocumentStore().addSheetFrom(sheet)
      this.setNotice('import.success', sheet.title)
    },
    setNotice(key: MessageKey, detail = '') {
      clearNoticeTimer()
      this.noticeKey = key
      this.noticeDetail = detail
      noticeTimer = setTimeout(() => {
        this.noticeKey = null
        this.noticeDetail = ''
        noticeTimer = undefined
      }, 4000)
    },
    notifyExportSuccess(path: string) {
      const name = path.split(/[\\/]/).pop() ?? path
      useToastStore().push({
        kind: 'success',
        titleKey: 'export.toastSuccess',
        detail: name,
        actions: [
          { type: 'open-path', labelKey: 'export.toastOpenFile', path },
          { type: 'reveal-path', labelKey: 'export.toastShowInFolder', path },
        ],
      })
    },
    notifyExportError(key: MessageKey, error?: unknown) {
      this.setError(key, error)
      this.errorOpen = false
      useToastStore().push({
        kind: 'error',
        titleKey: key,
        detail: this.errorDetail,
        actions: [{ type: 'export-error', labelKey: 'export.toastDetails' }],
        duration: 0,
      })
    },
    clearNotice() {
      clearNoticeTimer()
      this.noticeKey = null
      this.noticeDetail = ''
    },
    setError(key: MessageKey, error?: unknown) {
      this.errorKey = key
      this.errorOpen = true
      this.errorDetail =
        error instanceof Error
          ? error.message
          : typeof error === 'string'
            ? error
            : error
              ? String(error)
              : ''
    },
    openError() {
      if (this.errorKey) this.errorOpen = true
    },
    clearError() {
      this.errorKey = null
      this.errorDetail = ''
      this.errorOpen = false
    },
  },
})
