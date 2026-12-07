import { defineStore } from 'pinia'

import { replaceAllInsensitive, searchTopicTree, type SearchMatch } from '@/domain/search/search'
import { markerLabel } from '@/domain/markers/labels'
import type { Marker } from '@/domain/model/types'
import { translate } from '@/i18n'
import { useDocumentStore } from '@/stores/document'
import { useFocusStore } from '@/stores/focus'
import { useUiStore } from '@/stores/ui'

export type SearchMode = 'find' | 'replace'

export const useSearchStore = defineStore('search', {
  state: () => ({
    open: false,
    mode: 'find' as SearchMode,
    query: '',
    replacement: '',
    activeIndex: 0,
    navigated: false,
    focusRequest: 0,
  }),
  getters: {
    matches(): SearchMatch[] {
      const docStore = useDocumentStore()
      const uiStore = useUiStore()
      const locale = uiStore.locale

      return searchTopicTree(docStore.doc.root, this.query, {
        markerLabel: (marker: Marker) =>
          markerLabel(marker, (key, params) => translate(locale, key, params)),
      })
    },
    activeMatch(): SearchMatch | null {
      if (this.matches.length === 0) return null
      return this.matches[this.currentIndex] ?? null
    },
    currentIndex(): number {
      if (this.matches.length === 0) return 0
      return Math.min(this.activeIndex, this.matches.length - 1)
    },
    activeMatchId(): string | null {
      return this.activeMatch?.nodeId ?? null
    },
    matchIds(): Set<string> {
      return new Set(this.matches.map((match) => match.nodeId))
    },
    titleRangesById(): Map<string, SearchMatch['titleRanges']> {
      const map = new Map<string, SearchMatch['titleRanges']>()
      for (const match of this.matches) {
        if (match.titleRanges.length > 0) map.set(match.nodeId, match.titleRanges)
      }
      return map
    },
  },
  actions: {
    openFind() {
      this.open = true
      this.mode = 'find'
      this.activeIndex = 0
      this.navigated = false
      this.focusRequest += 1
    },
    openReplace() {
      this.open = true
      this.mode = 'replace'
      this.activeIndex = 0
      this.navigated = false
      this.focusRequest += 1
    },
    close() {
      this.open = false
      this.navigated = false
    },
    setQuery(query: string) {
      if (this.query === query) return
      this.query = query
      this.activeIndex = 0
      this.navigated = false
    },
    setReplacement(replacement: string) {
      this.replacement = replacement
    },
    toggleReplace() {
      this.mode = this.mode === 'replace' ? 'find' : 'replace'
    },
    activate(index: number) {
      const matches = this.matches
      if (matches.length === 0) return false

      const next = Math.max(0, Math.min(index, matches.length - 1))
      this.activeIndex = next
      this.navigated = true

      const docStore = useDocumentStore()
      const nodeId = matches[next].nodeId
      useFocusStore().exit()
      docStore.revealNode(nodeId)
      docStore.select(nodeId)
      return true
    },
    next() {
      const matches = this.matches
      if (matches.length === 0) return false

      if (!this.navigated) return this.activate(0)
      return this.activate((this.currentIndex + 1) % matches.length)
    },
    prev() {
      const matches = this.matches
      if (matches.length === 0) return false

      if (!this.navigated) return this.activate(matches.length - 1)
      return this.activate((this.currentIndex - 1 + matches.length) % matches.length)
    },
    replaceCurrent(): boolean {
      const match = this.activeMatch
      if (!match || !match.fields.includes('title')) return false

      const next = replaceAllInsensitive(match.title, this.query, this.replacement)
      if (next === match.title) return false

      const docStore = useDocumentStore()
      const changed = docStore.replaceTitles([{ nodeId: match.nodeId, title: next }])
      this.clampIndex()
      return changed
    },
    replaceAll(): boolean {
      const docStore = useDocumentStore()
      const updates: Array<{ nodeId: string; title: string }> = []

      for (const match of this.matches) {
        if (!match.fields.includes('title')) continue

        const next = replaceAllInsensitive(match.title, this.query, this.replacement)
        if (next !== match.title) updates.push({ nodeId: match.nodeId, title: next })
      }

      if (updates.length === 0) return false

      const changed = docStore.replaceTitles(updates)
      this.clampIndex()
      return changed
    },
    clampIndex() {
      const length = this.matches.length
      if (length === 0) {
        this.activeIndex = 0
        this.navigated = false
        return
      }

      this.activeIndex = Math.min(this.activeIndex, length - 1)
    },
  },
})
