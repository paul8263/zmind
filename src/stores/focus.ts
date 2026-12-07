import { defineStore } from 'pinia'

import {
  buildFocusSheet,
  resolveFocusIds,
  type FocusDisplay,
  type FocusMode,
} from '@/domain/focus/focus'
import type { MarkerType, MindMapSheet } from '@/domain/model/types'

import { useDocumentStore } from './document'

function toggleValue<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}

export const useFocusStore = defineStore('focus', {
  state: () => ({
    active: false,
    panelOpen: false,
    mode: 'branch' as FocusMode,
    display: 'dim' as FocusDisplay,
    markerTypes: [] as MarkerType[],
    priorities: [] as string[],
    progress: [] as string[],
  }),
  getters: {
    hasFilters(state): boolean {
      return (
        state.markerTypes.length > 0 || state.priorities.length > 0 || state.progress.length > 0
      )
    },
    focusIds(state): Set<string> {
      if (!state.active) return new Set()

      const docStore = useDocumentStore()
      return resolveFocusIds(docStore.doc.root, {
        mode: state.mode,
        branchIds: docStore.selectedNodeIds,
        filters: {
          markerTypes: state.markerTypes,
          priorities: state.priorities,
          progress: state.progress,
        },
      })
    },
    layoutSheet(): MindMapSheet {
      const docStore = useDocumentStore()
      if (!this.active) return docStore.doc

      return buildFocusSheet(docStore.doc, this.focusIds, this.display === 'hide')
    },
    exportSheet(): MindMapSheet {
      const docStore = useDocumentStore()
      if (!this.active) return docStore.doc

      return buildFocusSheet(docStore.doc, this.focusIds, true)
    },
  },
  actions: {
    enter(mode: FocusMode = 'branch') {
      this.active = true
      this.mode = mode
    },
    togglePanel() {
      if (!this.active) this.enter('branch')
      this.panelOpen = !this.panelOpen
    },
    openPanel() {
      if (!this.active) this.enter('branch')
      this.panelOpen = true
    },
    closePanel() {
      this.panelOpen = false
    },
    exit() {
      this.active = false
      this.panelOpen = false
      this.mode = 'branch'
      this.display = 'dim'
      this.markerTypes = []
      this.priorities = []
      this.progress = []
    },
    setMode(mode: FocusMode) {
      this.mode = mode
    },
    setDisplay(display: FocusDisplay) {
      this.display = display
    },
    toggleMarkerType(type: MarkerType) {
      this.markerTypes = toggleValue(this.markerTypes, type)
    },
    togglePriority(value: string) {
      this.priorities = toggleValue(this.priorities, value)
    },
    toggleProgress(value: string) {
      this.progress = toggleValue(this.progress, value)
    },
    clearFilters() {
      this.markerTypes = []
      this.priorities = []
      this.progress = []
    },
  },
})
