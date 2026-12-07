import { getCurrentWindow } from '@tauri-apps/api/window'
import { defineStore } from 'pinia'
import { nextTick } from 'vue'

import { findAncestorIds, findNode, findParent } from '@/domain/model/tree'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'
import {
  buildBranchWalkSteps,
  buildPresentationSheet,
  nextBranchStep,
  prevBranchStep,
  siblingIds as resolveSiblingIds,
  walkOrder,
  type PresentationFocusMode,
  type PresentationStep,
} from '@/domain/presentation/script'
import { isDesktop } from '@/lib/fileBridge'

import { useDocumentStore } from './document'
import { useSearchStore } from './search'
import { useUiStore } from './ui'
import { useViewportStore } from './viewport'

interface ViewportState {
  x: number
  y: number
  scale: number
}

let fullscreenListener: (() => void) | null = null

function canUseDomFullscreen(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.documentElement.requestFullscreen === 'function'
  )
}

export const usePresentationStore = defineStore('presentation', {
  state: () => ({
    active: false,
    expandedIds: [] as string[],
    activeNodeId: null as string | null,
    revealedIds: [] as string[],
    focusToken: 0,
    focusMode: 'step' as PresentationFocusMode,
    focusAnimating: false,
    laserActive: false,
    keepExpanded: false,
    sourceSheetId: null as string | null,
    previousViewport: null as ViewportState | null,
    wasFullscreen: false,
    fullscreenError: false,
  }),
  getters: {
    walk(state): TopicNode[] {
      if (!state.active) return []
      return walkOrder(useDocumentStore().doc.root)
    },
    stepIndex(state): number {
      const index = this.walk.findIndex((node) => node.id === state.activeNodeId)
      return index >= 0 ? index : 0
    },
    totalSteps(): number {
      return this.walk.length
    },
    activeNode(state): TopicNode | null {
      if (!state.activeNodeId) return null
      return findNode(useDocumentStore().doc.root, state.activeNodeId)
    },
    activeDepth(state): number {
      if (!state.activeNodeId) return 0
      return findAncestorIds(useDocumentStore().doc.root, state.activeNodeId).length
    },
    siblingIds(state): string[] {
      if (!state.activeNodeId) return []
      return resolveSiblingIds(useDocumentStore().doc.root, state.activeNodeId)
    },
    focusCount(): number {
      return this.siblingIds.length
    },
    activeNodeIndex(state): number {
      const index = this.siblingIds.indexOf(state.activeNodeId ?? '')
      return index >= 0 ? index : 0
    },
    canNext(): boolean {
      const node = this.activeNode
      if (!node) return false
      if (node.children.length > 0) return true
      return this.stepIndex < this.totalSteps - 1
    },
    canPrev(state): boolean {
      const node = this.activeNode
      if (!node) return false
      if (state.expandedIds.includes(node.id) && node.children.length > 0) return true
      return findParent(useDocumentStore().doc.root, node.id) !== null
    },
    layoutSheet(): MindMapSheet {
      const docStore = useDocumentStore()
      if (!this.active) return docStore.doc
      return buildPresentationSheet(docStore.doc, new Set(this.expandedIds))
    },
    exportSheet(): MindMapSheet {
      return this.layoutSheet
    },
    exportSteps(): PresentationStep[] {
      return buildBranchWalkSteps(useDocumentStore().doc)
    },
  },
  actions: {
    async start() {
      if (this.active) return

      const docStore = useDocumentStore()
      const viewportStore = useViewportStore()
      const uiStore = useUiStore()
      const searchStore = useSearchStore()

      const sheet = docStore.doc
      const root = sheet.root

      viewportStore.cancelAnimation()

      this.expandedIds = []
      this.activeNodeId = root.id
      this.revealedIds = []
      this.focusToken = 0
      this.focusMode = 'step'
      this.focusAnimating = false
      this.laserActive = false
      this.keepExpanded = false
      this.sourceSheetId = sheet.id
      this.previousViewport = {
        x: viewportStore.x,
        y: viewportStore.y,
        scale: viewportStore.scale,
      }
      this.fullscreenError = false
      this.active = true

      uiStore.closeTaskView()
      uiStore.closeAbout()
      uiStore.closeImagePreview()
      uiStore.onboardingOpen = false
      searchStore.close()
      docStore.stopEditing()

      await this.enterFullscreen()
      this.focusToken += 1
    },
    async stop() {
      if (!this.active) return

      const sourceSheetId = this.sourceSheetId
      const previous = this.previousViewport

      this.active = false
      this.expandedIds = []
      this.activeNodeId = null
      this.revealedIds = []
      this.laserActive = false
      this.keepExpanded = false
      this.focusAnimating = false
      this.sourceSheetId = null
      this.previousViewport = null

      this.removeFullscreenListener()
      await this.exitFullscreen()

      if (previous && sourceSheetId === useDocumentStore().activeSheetId) {
        await nextTick()
        useViewportStore().set(previous.x, previous.y, previous.scale)
      }

      await nextTick()
      document.querySelector<HTMLElement>('[data-mindmap-canvas]')?.focus({ preventScroll: true })
    },
    next() {
      if (!this.active) return

      const doc = useDocumentStore().doc
      const result = nextBranchStep(
        doc,
        {
          activeNodeId: this.activeNodeId ?? doc.root.id,
          expandedIds: new Set(this.expandedIds),
        },
        this.walk,
        { keepExpanded: this.keepExpanded },
      )
      if (!result) return

      this.expandedIds = [...result.expandedIds]
      this.activeNodeId = result.activeNodeId
      this.revealedIds = result.revealedIds
      this.focusMode = result.focusMode
      this.focusToken += 1
    },
    prev() {
      if (!this.active) return

      const doc = useDocumentStore().doc
      const result = prevBranchStep(doc, {
        activeNodeId: this.activeNodeId ?? doc.root.id,
        expandedIds: new Set(this.expandedIds),
      })
      if (!result) return

      this.expandedIds = [...result.expandedIds]
      this.activeNodeId = result.activeNodeId
      this.revealedIds = result.revealedIds
      this.focusMode = result.focusMode
      this.focusToken += 1
    },
    nextNode() {
      this.moveNode(1)
    },
    prevNode() {
      this.moveNode(-1)
    },
    moveNode(offset: number) {
      const ids = this.siblingIds
      if (ids.length < 2) return

      const current = ids.indexOf(this.activeNodeId ?? '')
      const index = current >= 0 ? current : 0
      const next = (index + offset + ids.length) % ids.length
      this.activeNodeId = ids[next]
      this.revealedIds = []
      this.focusMode = 'node'
      this.focusToken += 1
    },
    restart() {
      if (!this.active) return

      const root = useDocumentStore().doc.root
      this.expandedIds = []
      this.activeNodeId = root.id
      this.revealedIds = []
      this.focusMode = 'step'
      this.focusToken += 1
    },
    toggleLaser() {
      this.setLaser(!this.laserActive)
    },
    setLaser(active: boolean) {
      this.laserActive = active
    },
    toggleKeepExpanded() {
      this.keepExpanded = !this.keepExpanded
    },
    setKeepExpanded(value: boolean) {
      this.keepExpanded = value
    },
    setFocusAnimating(value: boolean) {
      this.focusAnimating = value
    },
    async enterFullscreen() {
      try {
        if (isDesktop()) {
          const win = getCurrentWindow()
          this.wasFullscreen = await win.isFullscreen()
          if (!this.wasFullscreen) await win.setFullscreen(true)
          return
        }

        this.wasFullscreen = Boolean(document.fullscreenElement)
        if (!this.wasFullscreen && canUseDomFullscreen()) {
          await document.documentElement.requestFullscreen()
          this.addFullscreenListener()
        }
      } catch {
        this.fullscreenError = true
      }
    },
    async exitFullscreen() {
      try {
        if (isDesktop()) {
          if (!this.wasFullscreen) await getCurrentWindow().setFullscreen(false)
          return
        }

        if (!this.wasFullscreen && document.fullscreenElement) {
          await document.exitFullscreen()
        }
      } catch {
        // Presentation has already ended; fullscreen restoration is best effort.
      }
    },
    addFullscreenListener() {
      if (typeof document === 'undefined') return
      this.removeFullscreenListener()

      fullscreenListener = () => {
        if (!this.active) return
        if (!this.wasFullscreen && !document.fullscreenElement) {
          void this.stop()
        }
      }
      document.addEventListener('fullscreenchange', fullscreenListener)
    },
    removeFullscreenListener() {
      if (!fullscreenListener || typeof document === 'undefined') return
      document.removeEventListener('fullscreenchange', fullscreenListener)
      fullscreenListener = null
    },
  },
})
