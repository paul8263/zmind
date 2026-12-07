import { getCurrentWindow } from '@tauri-apps/api/window'
import { defineStore } from 'pinia'
import { nextTick } from 'vue'

import { findNode } from '@/domain/model/tree'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'
import {
  buildPresentationSheet,
  buildPresentationSteps,
  type PresentationStep,
} from '@/domain/presentation/script'
import { isDesktop } from '@/lib/fileBridge'

import { useDocumentStore } from './document'
import { useSearchStore } from './search'
import { useUiStore } from './ui'
import { useViewportStore } from './viewport'

export type PresentationFocusMode = 'step' | 'node'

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
    steps: [] as PresentationStep[],
    stepIndex: 0,
    activeNodeId: null as string | null,
    focusToken: 0,
    focusMode: 'step' as PresentationFocusMode,
    focusAnimating: false,
    laserActive: false,
    sourceSheetId: null as string | null,
    previousViewport: null as ViewportState | null,
    wasFullscreen: false,
    fullscreenError: false,
  }),
  getters: {
    currentStep(state): PresentationStep | null {
      return state.steps[state.stepIndex] ?? null
    },
    totalSteps(state): number {
      return state.steps.length
    },
    canNext(state): boolean {
      return state.stepIndex < state.steps.length - 1
    },
    canPrev(state): boolean {
      return state.stepIndex > 0
    },
    activeNode(state): TopicNode | null {
      if (!state.activeNodeId) return null
      return findNode(useDocumentStore().doc.root, state.activeNodeId)
    },
    activeNodeIndex(state): number {
      const step = state.steps[state.stepIndex]
      if (!step) return 0
      const index = step.focusIds.indexOf(state.activeNodeId ?? '')
      return index >= 0 ? index : 0
    },
    layoutSheet(): MindMapSheet {
      const docStore = useDocumentStore()
      const step = this.steps[this.stepIndex]
      if (!this.active || !step) return docStore.doc
      return buildPresentationSheet(docStore.doc, step.revealDepth)
    },
    exportSheet(): MindMapSheet {
      return this.layoutSheet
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
      const steps = buildPresentationSteps(sheet)
      if (steps.length === 0) return

      viewportStore.cancelAnimation()

      this.steps = steps
      this.stepIndex = 0
      this.activeNodeId = steps[0].activeNodeId
      this.focusToken = 0
      this.focusMode = 'step'
      this.focusAnimating = false
      this.laserActive = false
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
      this.laserActive = false
      this.focusAnimating = false
      this.steps = []
      this.stepIndex = 0
      this.activeNodeId = null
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
      this.goToStep(this.stepIndex + 1)
    },
    prev() {
      this.goToStep(this.stepIndex - 1)
    },
    goToStep(index: number) {
      if (!this.active || !Number.isFinite(index)) return
      const next = Math.min(Math.max(0, Math.floor(index)), this.steps.length - 1)
      if (next === this.stepIndex) return

      this.stepIndex = next
      this.activeNodeId = this.steps[next]?.activeNodeId ?? null
      this.focusMode = 'step'
      this.focusToken += 1
    },
    nextNode() {
      this.moveNode(1)
    },
    prevNode() {
      this.moveNode(-1)
    },
    moveNode(offset: number) {
      const step = this.currentStep
      if (!step || step.focusIds.length < 2) return

      const current = step.focusIds.indexOf(this.activeNodeId ?? '')
      const index = current >= 0 ? current : 0
      const next = (index + offset + step.focusIds.length) % step.focusIds.length
      this.activeNodeId = step.focusIds[next]
      this.focusMode = 'node'
      this.focusToken += 1
    },
    toggleLaser() {
      this.setLaser(!this.laserActive)
    },
    setLaser(active: boolean) {
      this.laserActive = active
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
