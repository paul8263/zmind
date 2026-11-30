import { defineStore } from 'pinia'

import {
  createClipboardPayload,
  type TopicClipboardPayload,
  type TopicClipboardSource,
} from '@/domain/clipboard/payload'
import type { TopicNode } from '@/domain/model/types'

export const useClipboardStore = defineStore('clipboard', {
  state: () => ({
    payload: null as TopicClipboardPayload | null,
    lastPlainText: null as string | null,
  }),
  getters: {
    hasContent: (state) => Boolean(state.payload?.nodes.length),
  },
  actions: {
    remember(nodes: TopicNode[], source: TopicClipboardSource, assets?: Record<string, Uint8Array>) {
      this.payload = createClipboardPayload(nodes, source, assets)
    },
    setLastPlainText(text: string | null) {
      this.lastPlainText = text
    },
    clear() {
      this.payload = null
      this.lastPlainText = null
    },
  },
})
